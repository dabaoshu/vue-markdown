/**
 * 从工具折叠的正文里拆出「输入 / 输出」。
 * 协议把参数放在 markdown 围栏里，围栏标题形如「列出目录 输入」。
 */
import type { ChatBlock, ChatMessage, FoldNode } from './types';

/** 工具面板里的一块参数。 */
export type ToolIoSection = {
  /** 围栏标题，例如「列出目录 输入」。 */
  label: string;
  /** 围栏内原文。 */
  raw: string;
  /** 能解析为 JSON 时的缩进结果，否则保留原文。 */
  formatted: string;
};

/** 一次工具调用，供右侧面板使用。 */
export type ToolCall = {
  /** 消息 id 加块路径，流式更新时保持不变。 */
  key: string;
  title: string;
  sections: ToolIoSection[];
};

/**
 * 工具调用在消息树中的键。路径用子节点下标，从根层开始。
 * @param messageId 助手消息 id
 * @param path 如 `0.3`
 */
export function toolKey(messageId: string, path: string): string {
  return `${messageId}:${path}`;
}

/**
 * 能解析就格式化成两空格缩进的 JSON。单引号的列表会先换成双引号再试一次。
 * @param raw 围栏正文
 */
export function formatJsonText(raw: string): string {
  const text = raw.trim();
  if (!text) return '';
  const direct = readJsonValue(text);
  const parsed = direct.ok ? direct : readJsonValue(relaxQuotes(text));
  if (!parsed.ok) return text;
  return JSON.stringify(parsed.value, null, 2);
}

/**
 * 拆开已闭合和尚未闭合的围栏。流式输出停在半截时也能看到已到达的参数。
 * @param source 工具折叠里的文本
 */
export function parseToolIo(source: string): ToolIoSection[] {
  const sections: ToolIoSection[] = [];
  const closed = /```([^\n`]*)\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  let cursor = 0;
  while ((match = closed.exec(source))) {
    pushSection(sections, match[1] ?? '', match[2] ?? '');
    cursor = match.index + match[0].length;
  }
  const rest = source.slice(cursor);
  const open = /```([^\n`]*)\n([\s\S]*)$/.exec(rest);
  if (open) pushSection(sections, open[1] ?? '', open[2] ?? '');
  return sections;
}

/**
 * 收集一条消息里的工具调用，顺序与界面上的工具按钮一致。
 * @param message 助手消息
 */
export function collectToolCalls(message: ChatMessage): ToolCall[] {
  const calls: ToolCall[] = [];
  walkTools(message.blocks, '', (block, path) => {
    calls.push({
      key: toolKey(message.id, path),
      title: block.title,
      sections: parseToolIo(toolText(block))
    });
  });
  return calls;
}

/**
 * 按键找到当前选中的工具。消息被替换后找不到则返回 null。
 * @param messages 当前对话
 * @param key `toolKey` 的结果
 */
export function findToolCall(messages: readonly ChatMessage[], key: string): ToolCall | null {
  for (const message of messages) {
    const found = collectToolCalls(message).find((call) => call.key === key);
    if (found) return found;
  }
  return null;
}

/**
 * 拼出工具折叠里的文本。参数只出现在 text 子节点。
 * @param block 工具折叠
 */
function toolText(block: FoldNode): string {
  let text = '';
  for (const child of block.children) {
    if (child.kind === 'text') text += child.content;
  }
  return text;
}

/**
 * 深度遍历工具折叠，路径规则必须和 BlockList 的下标路径一致。
 * @param blocks 当前层
 * @param base 父路径
 * @param visit 命中工具时回调
 */
function walkTools(
  blocks: readonly ChatBlock[],
  base: string,
  visit: (block: FoldNode, path: string) => void
): void {
  blocks.forEach((block, index) => {
    if (block.kind !== 'fold') return;
    const path = base ? `${base}.${index}` : String(index);
    if (block.style === 'tool') visit(block, path);
    walkTools(block.children, path, visit);
  });
}

/**
 * 写入一块非空标题的参数。
 * @param sections 结果
 * @param label 围栏标题
 * @param body 围栏正文
 */
function pushSection(sections: ToolIoSection[], label: string, body: string): void {
  const title = label.trim();
  if (!title) return;
  const raw = body.replace(/\s+$/, '');
  sections.push({ label: title, raw, formatted: formatJsonText(raw) });
}

/**
 * 解析 JSON。半截流式文本和单引号列表都会失败，调用方再决定是否按原文展示。
 * @param text 候选文本
 */
function readJsonValue(text: string): { ok: true; value: unknown } | { ok: false } {
  if (!text) return { ok: false };
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false };
  }
}

/**
 * 仅当整段没有双引号时，把单引号换成双引号。已经是 JSON 的文本不会走进这里。
 * @param text 解析失败的原文
 */
function relaxQuotes(text: string): string {
  if (!text.includes("'") || text.includes('"')) return '';
  return text.replace(/'/g, '"');
}
