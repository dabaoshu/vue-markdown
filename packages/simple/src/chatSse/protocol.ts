import { reduceMessages } from '../../../components/message-parts/core/reduce';
import type { MessageDraft, MessageEvent } from '../../../components/message-parts/core/types';
import { matchMap, MODAL_MAP, type MapNode } from './mapTree';

/**
 * 多模态 Chat 的一个 SSE 包。
 * `result` 在有 type 时是模态对象的 JSON 字符串；没有 type 时就是纯文本。
 */
export interface SseEnvelope {
  chatUuid: string;
  finishReason: string;
  /** 0 完整，1 拆包结束，2 传输中不显示，3 传输中可以显示。缺省按 0 */
  status?: number;
  result: string;
}

/**
 * 历史接口 `multiAnswer` 的一项。
 * `content` 始终是字符串，折叠和文件的内容再套一层 JSON。
 */
export interface MultiAnswerItem {
  type?: string | null;
  content?: string | null;
  /** 0 完整。落库记录里都是 0 */
  status?: number | null;
  name?: string | null;
  width?: number | null;
  height?: number | null;
  redirect?: string | null;
}

/** 一个模态。历史 multiAnswer 和 SSE result 解析后都是这个形状 */
export interface ModalPiece {
  type?: string;
  content?: string;
  name?: string;
  width?: number;
  height?: number;
  redirect?: string;
}

/** 正在拼接的一个模态。status 为 2 或 3 时先留在这里 */
interface PendingModal {
  type: string;
  content: string;
  name?: string;
  width?: number;
  height?: number;
  redirect?: string;
  /** 已经写进树里的正文字数。续写只追加新增部分 */
  shown: number;
  /** 已经打开的 block。完成时复用，避免再 open 一次 */
  blockId: string | null;
}

/** 还没收到 foldEnd 的折叠。node 是打开它时命中的那一枝 */
interface OpenFold {
  id: string;
  title: string;
  node: MapNode;
}

/**
 * 一次回复的拼包状态。归约器不保存这些，每个回复单独建一份。
 */
export interface ChatAssembler {
  seq: number;
  pending: PendingModal | null;
  folds: OpenFold[];
  /** 根上还有一条还没被答案替换掉的过程文案 */
  leafProcess: boolean;
}

/**
 * 新建一份拼包状态。
 *
 * @returns 还没有折叠、也没有半包的状态
 */
export function createAssembler(): ChatAssembler {
  return { seq: 0, pending: null, folds: [], leafProcess: false };
}

/**
 * 把一行 SSE 解成包。不是 `data:` 行时返回 null。
 *
 * @param line 传输里的一行
 * @returns 包。空行、注释或坏 JSON 返回 null
 */
export function parseSseLine(line: string): SseEnvelope | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('data:')) {
    return null;
  }
  const body = trimmed.slice(5).trim();
  if (!body || body === '[DONE]') {
    return null;
  }
  try {
    const value = JSON.parse(body) as Partial<SseEnvelope>;
    if (typeof value.result !== 'string') {
      return null;
    }
    return {
      chatUuid: typeof value.chatUuid === 'string' ? value.chatUuid : '',
      finishReason: typeof value.finishReason === 'string' ? value.finishReason : '',
      status: typeof value.status === 'number' ? value.status : 0,
      result: value.result
    };
  } catch (error) {
    console.error('[chat-sse] SSE 行不是 JSON', error);
    return null;
  }
}

/**
 * 喂一个 SSE 包，得到这一包要交给归约器的事件。
 * 先拼 content，再在当前折叠的子树里找落点。status 为 2 时只拼，不写树。
 *
 * @param state 当前回复的拼包状态
 * @param envelope 一个 SSE 包
 * @returns 零条或多条事件
 */
export function feedEnvelope(state: ChatAssembler, envelope: SseEnvelope): MessageEvent[] {
  if (envelope.finishReason === 'stop') {
    return finishTurn(state);
  }
  if (!envelope.result) {
    return [];
  }
  const status = envelope.status ?? 0;
  const events: MessageEvent[] = [];
  if (status === 0 && state.pending) {
    events.push(...writePending(state, true));
  }
  state.pending = absorb(status === 0 ? null : state.pending, parseResult(envelope.result));
  if (status === 2) {
    return events;
  }
  events.push(...writePending(state, status !== 3));
  return events;
}

/**
 * 把一条回复的 multiAnswer 收成片段树。
 * 每一项都按完整模态写入，最后关掉还开着的折叠。
 *
 * @param items 历史记录里的 multiAnswer
 * @returns 这一条回复的草稿
 */
export function transformMultiAnswer(items: readonly MultiAnswerItem[]): MessageDraft {
  const state = createAssembler();
  const events: MessageEvent[] = [];
  for (const item of items) {
    events.push(...feedEnvelope(state, answerEnvelope(item)));
  }
  events.push(
    ...feedEnvelope(state, { chatUuid: '', finishReason: 'stop', status: 0, result: '' })
  );
  return reduceMessages(events);
}

/**
 * 历史项转成适配器认识的完整包。用不到的 null 字段丢掉。
 *
 * @param item multiAnswer 的一项
 * @returns status 为 0 的包
 */
function answerEnvelope(item: MultiAnswerItem): SseEnvelope {
  const piece: ModalPiece = {
    type: item.type || 'text',
    content: item.content ?? ''
  };
  if (typeof item.name === 'string') {
    piece.name = item.name;
  }
  if (typeof item.width === 'number') {
    piece.width = item.width;
  }
  if (typeof item.height === 'number') {
    piece.height = item.height;
  }
  if (typeof item.redirect === 'string') {
    piece.redirect = item.redirect;
  }
  return {
    chatUuid: '',
    finishReason: '',
    status: typeof item.status === 'number' ? item.status : 0,
    result: JSON.stringify(piece)
  };
}

/**
 * 按当前这一枝把半包写成事件。
 * 没收齐时只写正文、叶子过程和块，折叠要等最后一包。
 *
 * @param state 拼包状态
 * @param done 这一模态是否已经收齐
 * @returns 这一拍的事件
 */
function writePending(state: ChatAssembler, done: boolean): MessageEvent[] {
  const pending = state.pending;
  if (!pending) {
    return [];
  }
  const node = findNode(state, pending);
  if (!node) {
    if (done) {
      state.pending = null;
      console.error('[chat-sse] 映射树上没有这个节点', pending.type);
    }
    return [];
  }
  if (!done && !canShowEarly(node)) {
    return [];
  }
  const events = toEvents(state, pending, node, done);
  if (done) {
    state.pending = null;
  }
  return events;
}

/**
 * 命中的落点对应哪些事件。
 *
 * @param state 拼包状态
 * @param pending 半包
 * @param node 映射节点
 * @param done 是否已经收齐
 * @returns 事件
 */
function toEvents(
  state: ChatAssembler,
  pending: PendingModal,
  node: MapNode,
  done: boolean
): MessageEvent[] {
  switch (node.place) {
    case 'skip':
      return [];
    case 'markdown':
      return appendText(state, pending);
    case 'process':
      return node.children ? openFold(state, pending, node) : replaceProcess(state, pending.content);
    case 'tool':
      return openFold(state, pending, node);
    case 'close':
      return closeFold(state, pending.content);
    case 'block':
      return showBlock(state, pending, done);
    default: {
      const unexpected: never = node.place;
      console.error('[chat-sse] 未知映射落点', unexpected);
      return [];
    }
  }
}

/**
 * 半包阶段就能写进树的落点。有子树的折叠要等收齐。
 *
 * @param node 命中的映射节点
 * @returns 是否在 status 为 3 时就显示
 */
function canShowEarly(node: MapNode): boolean {
  if (node.place === 'markdown' || node.place === 'block') {
    return true;
  }
  return node.place === 'process' && !node.children;
}

/**
 * 当前折叠的子树。还在根上时用整棵映射树。
 * foldStart 才看 foldStyle，避免半包 JSON 把思考误当成普通折叠。
 *
 * @param state 拼包状态
 * @param pending 半包
 * @returns 命中的节点。这一枝不认它时返回 null
 */
function findNode(state: ChatAssembler, pending: PendingModal): MapNode | null {
  const frame = state.folds[state.folds.length - 1];
  const style = pending.type === 'foldStart' ? readFold(pending.content).style : '';
  return matchMap(frame?.node.children ?? MODAL_MAP, pending.type, style);
}

/**
 * 流结束。先交还没写完的半包，再从内到外关掉折叠。
 *
 * @param state 拼包状态
 * @returns 收束事件，最后一条是 turn.close
 */
function finishTurn(state: ChatAssembler): MessageEvent[] {
  const events = state.pending ? writePending(state, true) : [];
  while (state.folds.length > 0) {
    const frame = state.folds[state.folds.length - 1];
    events.push(...closeFold(state, JSON.stringify({ content: frame.title })));
  }
  if (state.leafProcess) {
    events.push({ type: 'process.settle' });
    state.leafProcess = false;
  }
  events.push({ type: 'turn.close' });
  return events;
}

/**
 * 根上的过程文案只是等待提示。真正的答案、折叠或块到来时删掉它。
 *
 * @param state 拼包状态
 * @returns 需要的话一条 process.remove
 */
function clearLeaf(state: ChatAssembler): MessageEvent[] {
  if (!state.leafProcess || state.folds.length > 0) {
    return [];
  }
  state.leafProcess = false;
  return [{ type: 'process.remove' }];
}

/**
 * 追加正文。只追加还没写过的后半段。
 *
 * @param state 拼包状态
 * @param pending 正文半包
 * @returns 追加事件。没有新字时为空
 */
function appendText(state: ChatAssembler, pending: PendingModal): MessageEvent[] {
  const fresh = pending.content.slice(pending.shown);
  pending.shown = pending.content.length;
  if (!fresh) {
    return [];
  }
  return [...clearLeaf(state), { type: 'markdown.append', text: fresh }];
}

/**
 * 过程文案后来的包替换前一条。
 *
 * @param state 拼包状态
 * @param text 当前完整文案
 * @returns 删除旧文案并写入新文案
 */
function replaceProcess(state: ChatAssembler, text: string): MessageEvent[] {
  const events: MessageEvent[] = [];
  if (state.leafProcess) {
    events.push({ type: 'process.remove' });
  }
  events.push({ type: 'process.set', text });
  state.leafProcess = true;
  return events;
}

/**
 * 打开折叠。button 是工具，其余是容器过程。
 *
 * @param state 拼包状态
 * @param pending 已经收齐的 foldStart
 * @param node 命中的那一枝
 * @returns 打开事件
 */
function openFold(state: ChatAssembler, pending: PendingModal, node: MapNode): MessageEvent[] {
  const title = readFold(pending.content).title;
  const id = nextId(state, 'fold');
  const events = clearLeaf(state);
  state.folds.push({ id, title, node });
  if (node.place === 'tool') {
    events.push(
      { type: 'tool.open', id, name: title },
      { type: 'tool.phase', id, phase: 'running' }
    );
    return events;
  }
  events.push({ type: 'process.open', id, text: title });
  return events;
}

/**
 * 关掉最近一层折叠。
 * 过程用 foldEnd 的标题替换。工具名字不能改，新标题补成工具里的一段正文。
 *
 * @param state 拼包状态
 * @param content foldEnd 的 content
 * @returns 关闭事件。没有可关的折叠时为空
 */
function closeFold(state: ChatAssembler, content: string): MessageEvent[] {
  const frame = state.folds.pop();
  if (!frame) {
    console.error('[chat-sse] foldEnd 没有对应的 foldStart');
    return [];
  }
  const title = readFold(content).title;
  if (frame.node.place === 'tool') {
    const events: MessageEvent[] = [];
    if (title && title !== frame.title) {
      events.push({ type: 'markdown.break' }, { type: 'markdown.append', text: title });
    }
    events.push(
      { type: 'tool.phase', id: frame.id, phase: 'succeeded' },
      { type: 'tool.close', id: frame.id }
    );
    return events;
  }
  return [{ type: 'process.close', id: frame.id, text: title || frame.title }];
}

/**
 * 宿主块。预览时先打开，完成时更新数据再关掉。
 *
 * @param state 拼包状态
 * @param pending 半包
 * @param done 是否已经是最后一包
 * @returns block 事件
 */
function showBlock(state: ChatAssembler, pending: PendingModal, done: boolean): MessageEvent[] {
  const events = clearLeaf(state);
  const id = pending.blockId ?? nextId(state, 'block');
  if (!pending.blockId) {
    events.push({ type: 'block.open', id, blockType: pending.type });
    pending.blockId = id;
  }
  events.push({ type: 'block.data', id, data: blockData(pending) });
  if (done) {
    events.push({ type: 'block.close', id });
  }
  return events;
}

/**
 * 把 result 解成模态。解不开或没有 type 时按纯文本。
 *
 * @param result SSE 的 result 字符串
 * @returns 模态
 */
function parseResult(result: string): ModalPiece {
  const trimmed = result.trim();
  if (!trimmed.startsWith('{')) {
    return { type: 'text', content: result };
  }
  try {
    const value = JSON.parse(trimmed) as unknown;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const record = value as Record<string, unknown>;
      return {
        type: typeof record.type === 'string' && record.type ? record.type : 'text',
        content: typeof record.content === 'string' ? record.content : result,
        name: typeof record.name === 'string' ? record.name : undefined,
        width: typeof record.width === 'number' ? record.width : undefined,
        height: typeof record.height === 'number' ? record.height : undefined,
        redirect: typeof record.redirect === 'string' ? record.redirect : undefined
      };
    }
  } catch (error) {
    console.error('[chat-sse] result 不是模态 JSON', error);
  }
  return { type: 'text', content: result };
}

/**
 * 把后续包的 content 接到半包上。第一个包上的 name、宽高保留。
 *
 * @param pending 已有半包。没有时新建
 * @param piece 当前包
 * @returns 合并后的半包
 */
function absorb(pending: PendingModal | null, piece: ModalPiece): PendingModal {
  if (!pending) {
    return {
      type: piece.type || 'text',
      content: piece.content ?? '',
      name: piece.name,
      width: piece.width,
      height: piece.height,
      redirect: piece.redirect,
      shown: 0,
      blockId: null
    };
  }
  return {
    ...pending,
    type: pending.type || piece.type || 'text',
    content: pending.content + (piece.content ?? ''),
    name: pending.name ?? piece.name,
    width: pending.width ?? piece.width,
    height: pending.height ?? piece.height,
    redirect: pending.redirect ?? piece.redirect
  };
}

/**
 * 按类型整理 block.data。推荐问截到 3 条，并丢掉超过 100 字的条目。
 *
 * @param pending 已收齐或正在预览的模态
 * @returns 交给 block.data 的数据
 */
function blockData(pending: PendingModal): unknown {
  if (pending.type === 'image' || pending.type === 'icon') {
    return {
      url: pending.content,
      name: pending.name ?? '',
      width: pending.width ?? null,
      height: pending.height ?? null
    };
  }
  if (pending.type === 'link') {
    return { url: pending.content, name: pending.name ?? '' };
  }
  if (pending.type === 'recommend') {
    return readRecommend(pending.content);
  }
  const parsed = readJson(pending.content);
  if (parsed !== undefined) {
    return parsed;
  }
  return {
    content: pending.content,
    name: pending.name ?? '',
    redirect: pending.redirect ?? '',
    partial: true
  };
}

/**
 * 推荐问最多 3 条，单条最多 100 字。
 *
 * @param content 字符串数组的 JSON
 * @returns 可以展示的问句
 */
function readRecommend(content: string): string[] {
  const parsed = readJson(content);
  if (!Array.isArray(parsed)) {
    return [];
  }
  const kept: string[] = [];
  for (const item of parsed) {
    if (typeof item !== 'string' || item.length === 0 || item.length > 100) {
      continue;
    }
    kept.push(item);
    if (kept.length === 3) {
      break;
    }
  }
  return kept;
}

/**
 * 读折叠 content。不是 JSON 时整段当作标题。
 *
 * @param content foldStart 或 foldEnd 的 content
 * @returns 标题和 foldStyle
 */
function readFold(content: string): { title: string; style: string } {
  const parsed = readJson(content);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { title: content, style: '' };
  }
  const record = parsed as Record<string, unknown>;
  return {
    title: typeof record.content === 'string' ? record.content : content,
    style: typeof record.foldStyle === 'string' ? record.foldStyle : ''
  };
}

/**
 * 解析 JSON。失败时返回 undefined，半包内容本来就可能还不完整。
 *
 * @param text 可能是 JSON 的字符串
 * @returns 解析结果。空串或坏 JSON 为 undefined
 */
function readJson(text: string): unknown {
  if (!text) {
    return undefined;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * 生成业务侧 id。和归约器的 md-N、proc-N 分开。
 *
 * @param state 拼包状态
 * @param prefix id 前缀
 * @returns 新 id
 */
function nextId(state: ChatAssembler, prefix: 'fold' | 'block'): string {
  state.seq += 1;
  return `${prefix}-${state.seq}`;
}
