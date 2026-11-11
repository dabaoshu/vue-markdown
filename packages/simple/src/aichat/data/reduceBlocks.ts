/**
 * 把扁平协议块收成折叠树。流式 token 与历史整段走同一套规则。
 */
import { readJson } from './json';
import { materialize } from './parseModalities';
import type {
  ChatBlock,
  FoldMeta,
  FoldNode,
  FoldStyle,
  RawPart,
  RawPartType,
  ReduceResult
} from './types';

const RAW_PART_TYPES: readonly RawPartType[] = [
  'process',
  'foldStart',
  'foldEnd',
  'text',
  'link',
  'image',
  'recommend',
  'echarts',
  'askMore',
  'icon',
  'video',
  'hidden',
  'slice',
  'button',
  'slices',
  'sourceSlice',
  'dataCard',
  'File',
  'UndoneFile',
  'confirmation'
];

/**
 * 判断字符串是不是已知协议类型。
 * @param type 原始 type 字段
 */
function isRawPartType(type: string): type is RawPartType {
  return (RAW_PART_TYPES as readonly string[]).includes(type);
}

/**
 * 把协议 foldStyle 收成三种外观。
 * @param value 协议里的 foldStyle
 */
function readFoldStyle(value: unknown): FoldStyle {
  if (value === 'think') return 'think';
  if (value === 'button') return 'tool';
  return 'task';
}

/**
 * 解析折叠 content。start 缺省展开，end 缺省收起。
 * @param content 协议 content，正常是 JSON 字符串
 * @param phase 来自 foldStart 还是 foldEnd
 */
export function parseFoldMeta(content: string, phase: 'start' | 'end'): FoldMeta {
  const expandedFallback = phase === 'start';
  const fallback: FoldMeta = {
    iconUrl: '',
    foldStyle: 'task',
    title: content,
    expanded: expandedFallback
  };
  const parsed = readJson(content, '折叠元数据');
  if (!parsed || typeof parsed !== 'object') return fallback;
  const raw = parsed as Record<string, unknown>;
  return {
    iconUrl: typeof raw.iconUrl === 'string' ? raw.iconUrl : '',
    foldStyle: readFoldStyle(raw.foldStyle),
    title: typeof raw.content === 'string' ? raw.content : '',
    expanded: typeof raw.expanded === 'boolean' ? raw.expanded : expandedFallback
  };
}

/**
 * 把接口上的松散对象收成 RawPart。未知 type 返回 null。
 * @param input multiResult 解析结果，或历史里的一块
 */
export function toRawPart(input: unknown): RawPart | null {
  if (!input || typeof input !== 'object') return null;
  const row = input as {
    type?: unknown;
    content?: unknown;
    status?: unknown;
    name?: unknown;
    width?: unknown;
    height?: unknown;
    redirect?: unknown;
  };
  if (typeof row.type !== 'string' || !isRawPartType(row.type)) {
    console.warn('[aichat] 忽略未知块', row.type);
    return null;
  }
  let content = '';
  if (typeof row.content === 'string') content = row.content;
  else if (row.content != null) content = JSON.stringify(row.content);
  const status = typeof row.status === 'number' ? row.status : 0;
  const redirect =
    typeof row.redirect === 'string'
      ? row.redirect
      : row.redirect == null
        ? ''
        : JSON.stringify(row.redirect);
  return {
    type: row.type,
    content,
    status,
    name: typeof row.name === 'string' ? row.name : '',
    width: typeof row.width === 'number' ? row.width : null,
    height: typeof row.height === 'number' ? row.height : null,
    redirect
  };
}

/**
 * 解析流式 multiResult 字符串。
 * @param raw multiResult 字段
 */
export function parseMultiResult(raw: string): RawPart | null {
  return toRawPart(readJson(raw, 'multiResult'));
}

/**
 * 把文本追加到当前层。空串跳过；与上一个文本块合并。
 * @param list 当前层的子节点
 * @param content 本段文本
 */
function appendText(list: ChatBlock[], content: string): void {
  if (content === '') return;
  const last = list[list.length - 1];
  if (last && last.kind === 'text') {
    last.content += content;
    return;
  }
  list.push({ kind: 'text', content });
}

/** 归约时的写入位置。stack 只记住还没闭合的折叠，不是流事件。 */
export interface PartCursor {
  blocks: ChatBlock[];
  stack: FoldNode[];
  statusText: string;
  hidden: string[];
  /** 同一种模态还没收到结束包时的拼接结果。 */
  pending: RawPart | null;
  /** 传输中的 status=3 已经插入过当前层。后续包要替换它。 */
  placed: boolean;
}

/**
 * 新建一棵空树。后续用 applyRawPart 往里写。
 */
export function createPartCursor(): PartCursor {
  return { blocks: [], stack: [], statusText: '', hidden: [], pending: null, placed: false };
}

/**
 * 把一块协议写进已有的树。调用后这块原始数据不再保留。
 * @param cursor 当前树和未闭合折叠
 * @param part 刚解析出的一块
 */
/**
 * 当前写入层：栈顶折叠的 children，否则根。
 * @param cursor 归约光标
 */
function currentList(cursor: PartCursor): ChatBlock[] {
  const top = cursor.stack[cursor.stack.length - 1];
  return top ? top.children : cursor.blocks;
}

/**
 * 同类型的后续包只追加 content，其它字段沿用第一包。
 * @param pending 还没结束的包
 * @param part 新到的包
 */
function mergePending(pending: RawPart | null, part: RawPart): RawPart {
  if (!pending || pending.type !== part.type) return { ...part };
  return {
    ...pending,
    content: pending.content + part.content,
    status: part.status,
    name: part.name || pending.name,
    width: part.width ?? pending.width,
    height: part.height ?? pending.height,
    redirect: part.redirect || pending.redirect
  };
}

/**
 * 把已经能展示的一块写进当前层。replace 时换掉刚插入的半包。
 * @param cursor 归约光标
 * @param block 渲染块
 * @param replace 是否替换上一块
 */
function placeBlock(cursor: PartCursor, block: ChatBlock, replace: boolean): void {
  const list = currentList(cursor);
  if (replace && list.length > 0) list.pop();
  list.push(block);
}

/** 一块协议写入后的结果。block 表示当前层多了一块，可以在下一包里替换。 */
type CommitResult = 'block' | 'meta' | 'wait';

/**
 * 折叠开始或结束。JSON 还没齐时继续等待。
 * @param cursor 归约光标
 * @param part 拼好的折叠包
 */
function commitFold(cursor: PartCursor, part: RawPart): CommitResult {
  if (part.type !== 'foldStart' && part.type !== 'foldEnd') return 'wait';
  const parsed = readJson(part.content, part.type);
  if (parsed == null && part.status === 3) return 'wait';
  if (part.type === 'foldStart') {
    if (cursor.placed) cursor.stack.pop();
    const meta = parseFoldMeta(part.content, 'start');
    const fold: FoldNode = {
      kind: 'fold',
      style: meta.foldStyle,
      title: meta.title,
      iconUrl: meta.iconUrl,
      expanded: meta.expanded,
      children: [],
      closed: false
    };
    placeBlock(cursor, fold, cursor.placed);
    cursor.stack.push(fold);
    return 'block';
  }
  const fold = cursor.stack.pop();
  if (!fold) {
    console.warn('[aichat] foldEnd 没有匹配的 foldStart');
    return 'meta';
  }
  const meta = parseFoldMeta(part.content, 'end');
  if (meta.title) fold.title = meta.title;
  fold.expanded = meta.expanded;
  if (meta.iconUrl) fold.iconUrl = meta.iconUrl;
  fold.closed = true;
  return 'meta';
}

/**
 * 把暂存包写成一块。status=2 继续等待。
 * @param cursor 归约光标
 * @param part 拼好的协议块
 * @param replace 是否替换已插入的半包
 */
function commitPart(cursor: PartCursor, part: RawPart, replace: boolean): CommitResult {
  if (part.status === 2) return 'wait';
  if (part.type === 'foldStart' || part.type === 'foldEnd') {
    return commitFold(cursor, part);
  }
  const produced = materialize(part);
  switch (produced.type) {
    case 'wait':
      return 'wait';
    case 'drop':
      return 'meta';
    case 'process':
      cursor.statusText = produced.text;
      return 'meta';
    case 'hidden':
      if (replace && cursor.hidden.length > 0) cursor.hidden.pop();
      if (produced.text) cursor.hidden.push(produced.text);
      return 'meta';
    case 'block':
      placeBlock(cursor, produced.block, replace);
      return 'block';
    default: {
      const unknown: never = produced;
      return unknown;
    }
  }
}

/**
 * 换模态前结束上一种。传了一半的 status=2 不展示。
 * @param cursor 归约光标
 */
function flushPending(cursor: PartCursor): void {
  const pending = cursor.pending;
  if (!pending) return;
  if (pending.status !== 2 && !cursor.placed) commitPart(cursor, pending, false);
  cursor.pending = null;
  cursor.placed = false;
}

/**
 * 把一块协议写进已有的树。调用后这块原始数据不再保留。
 * @param cursor 当前树和未闭合折叠
 * @param part 刚解析出的一块
 */
export function applyRawPart(cursor: PartCursor, part: RawPart): void {
  if (part.type === 'text') {
    flushPending(cursor);
    appendText(currentList(cursor), part.content);
    return;
  }
  if (cursor.pending && cursor.pending.type !== part.type) flushPending(cursor);
  const merged = mergePending(cursor.pending, part);
  cursor.pending = merged;
  if (merged.status === 2) return;
  const wrote = commitPart(cursor, merged, cursor.placed);
  if (wrote === 'wait') return;
  if (merged.status === 3 && (wrote === 'block' || merged.type === 'hidden')) {
    cursor.placed = true;
    return;
  }
  cursor.pending = null;
  cursor.placed = false;
}

/**
 * 将一整段扁平块归约为树。历史这样用；流式应逐块 applyRawPart。
 * @param parts 按顺序排列的协议块
 */
export function reduceParts(parts: readonly RawPart[]): ReduceResult {
  const cursor = createPartCursor();
  for (const part of parts) applyRawPart(cursor, part);
  flushPending(cursor);
  return {
    blocks: cursor.blocks,
    openDepth: cursor.stack.length,
    statusText: cursor.statusText,
    hidden: cursor.hidden
  };
}

/**
 * 深度遍历块树。
 * @param blocks 根层块
 * @param visit 访问回调
 */
export function visitBlocks(blocks: readonly ChatBlock[], visit: (block: ChatBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    if (block.kind === 'fold') visitBlocks(block.children, visit);
  }
}
