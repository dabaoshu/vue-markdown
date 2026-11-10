/**
 * 流式 NDJSON：一行一个 JSON。正文是 multiResult，解析后写进折叠树。
 * 半行留在 buffer，不当成坏数据丢掉。
 */
import { readJson } from './json';
import {
  applyRawPart,
  createPartCursor,
  parseMultiResult,
  type PartCursor
} from './reduceBlocks';
import type { StreamEvent } from './types';

/**
 * 从 extend JSON 里取 eventId 和来源应用名。
 * @param extend 原始 extend 字符串
 */
function readExtend(extend: string): { eventId: number; fromApp: string } {
  if (!extend) return { eventId: 0, fromApp: '' };
  const parsed = readJson(extend, 'extend');
  if (!parsed || typeof parsed !== 'object') return { eventId: 0, fromApp: '' };
  const raw = parsed as { eventId?: unknown; fromApp?: unknown };
  return {
    eventId: typeof raw.eventId === 'number' ? raw.eventId : 0,
    fromApp: typeof raw.fromApp === 'string' ? raw.fromApp : ''
  };
}

/**
 * extend 一律收成字符串。对象先序列化，避免丢掉线上的原文形状。
 * @param value 线上的 extend
 */
function extendOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') return JSON.stringify(value);
  return '';
}

/**
 * 取出 multiResult。字符串原样保留；对象收成字符串，留给同一次解析。
 * @param value 线上的 multiResult
 */
function multiResultOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') return JSON.stringify(value);
  return '';
}

/**
 * 把一个对象收成流事件。字段与线上一行 JSON 一致，extend 不拆开。
 * @param value 已解析的 JSON
 */
export function streamEventFrom(value: unknown): StreamEvent | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  return {
    messageId: typeof raw.messageId === 'number' ? raw.messageId : 0,
    result: typeof raw.result === 'string' ? raw.result : '',
    multiResult: multiResultOf(raw.multiResult),
    finishReason: typeof raw.finishReason === 'string' ? raw.finishReason : '',
    queryTime: typeof raw.queryTime === 'number' ? raw.queryTime : 0,
    extend: extendOf(raw.extend)
  };
}

/**
 * 解析一行流式 JSON。空行、`[DONE]` 返回 null；坏 JSON 打日志后返回 null。
 * SSE 的 `data:` 前缀会先去掉。
 * @param line 一行文本，可以带首尾空白
 */
export function parseStreamLine(line: string): StreamEvent | null {
  let trimmed = line.trim();
  if (trimmed.startsWith('data:')) trimmed = trimmed.slice(5).trim();
  if (!trimmed || trimmed === '[DONE]') return null;
  return streamEventFrom(readJson(trimmed, '流式行'));
}

/**
 * 增量解析。未以换行结束的尾巴留在 buffer。
 * @param buffer 上次剩下的半行
 * @param incoming 新到达的文本
 */
export function parseStreamChunk(
  buffer: string,
  incoming: string
): { events: StreamEvent[]; buffer: string } {
  const lines = (buffer + incoming).split(/\r?\n/);
  const nextBuffer = lines.pop() ?? '';
  const events: StreamEvent[] = [];
  for (const line of lines) {
    const event = parseStreamLine(line);
    if (event) events.push(event);
  }
  return { events, buffer: nextBuffer };
}

/**
 * 解析一整段 NDJSON。最后一行即使没有换行也会尝试解析。
 * @param text 完整流文本
 */
export function parseStreamDocument(text: string): StreamEvent[] {
  const parsed = parseStreamChunk('', text);
  const tail = parseStreamLine(parsed.buffer);
  return tail ? [...parsed.events, tail] : parsed.events;
}

/**
 * 已到达的流在树上的位置。seen 只用来跳过重复 eventId，原始事件不保存。
 */
export interface StreamTree extends PartCursor {
  seen: Set<number>;
  messageId: number;
  fromApp: string;
  finished: boolean;
}

/**
 * 开始一轮流式归约。
 */
export function createStreamTree(): StreamTree {
  return {
    ...createPartCursor(),
    seen: new Set(),
    messageId: 0,
    fromApp: '',
    finished: false
  };
}

/**
 * 消费一条流事件。先记下标识，再解析 multiResult 写进树，然后丢掉这条事件。
 * @param tree 当前回复树
 * @param event 刚到达的一行
 */
export function appendStreamEvent(tree: StreamTree, event: StreamEvent): void {
  const identity = readExtend(event.extend);
  if (identity.eventId > 0) {
    if (tree.seen.has(identity.eventId)) return;
    tree.seen.add(identity.eventId);
  }
  if (!tree.messageId && event.messageId) tree.messageId = event.messageId;
  if (!tree.fromApp && identity.fromApp) tree.fromApp = identity.fromApp;
  if (event.finishReason.trim() !== '') tree.finished = true;
  if (!event.multiResult) return;
  const part = parseMultiResult(event.multiResult);
  if (part) applyRawPart(tree, part);
}
