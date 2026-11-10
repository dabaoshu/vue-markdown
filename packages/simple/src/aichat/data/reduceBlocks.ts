/**
 * 把扁平协议块收成折叠树。流式 token 与历史整段走同一套规则。
 */
import { readJson } from './json';
import type {
  ChatBlock,
  ConfirmationQuestion,
  FilePayload,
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
  'File',
  'recommend',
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
  const row = input as { type?: unknown; content?: unknown; status?: unknown };
  if (typeof row.type !== 'string' || !isRawPartType(row.type)) {
    console.warn('[aichat] 忽略未知块', row.type);
    return null;
  }
  let content = '';
  if (typeof row.content === 'string') content = row.content;
  else if (row.content != null) content = JSON.stringify(row.content);
  const status = typeof row.status === 'number' ? row.status : 0;
  return { type: row.type, content, status };
}

/**
 * 解析流式 multiResult 字符串。
 * @param raw multiResult 字段
 */
export function parseMultiResult(raw: string): RawPart | null {
  return toRawPart(readJson(raw, 'multiResult'));
}

/**
 * 解析推荐问。失败时返回空数组。
 * @param content JSON 数组字符串
 */
function parseRecommend(content: string): string[] {
  const data = readJson(content, 'recommend');
  if (!Array.isArray(data)) return [];
  return data.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
}

/**
 * 解析二次确认题目。
 * @param content JSON 数组字符串
 */
function parseQuestions(content: string): ConfirmationQuestion[] {
  const data = readJson(content, 'confirmation');
  if (!Array.isArray(data)) return [];
    const questions: ConfirmationQuestion[] = [];
    for (const item of data) {
      if (!item || typeof item !== 'object') continue;
      const row = item as Record<string, unknown>;
      const options = Array.isArray(row.options)
        ? row.options.filter((option): option is string => typeof option === 'string')
        : [];
      questions.push({
        type: typeof row.type === 'string' ? row.type : 'SINGLE',
        title: typeof row.title === 'string' ? row.title : '',
        options
      });
    }
    return questions;
}

/**
 * 解析文件卡片。缺文件名和下载地址时视为无效。
 * @param content JSON 对象字符串
 */
function parseFile(content: string): FilePayload | null {
  const parsed = readJson(content, 'File');
  if (!parsed || typeof parsed !== 'object') return null;
  const raw = parsed as Record<string, unknown>;
    const fileName = typeof raw.fileName === 'string' ? raw.fileName : '';
    const downloadUrl = typeof raw.downloadUrl === 'string' ? raw.downloadUrl : '';
    if (!fileName && !downloadUrl) return null;
    return {
      fileName,
      fileKey: typeof raw.fileKey === 'string' ? raw.fileKey : '',
      fileSize: typeof raw.fileSize === 'number' ? raw.fileSize : null,
      security: typeof raw.security === 'string' ? raw.security : '',
      downloadUrl
    };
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

/**
 * 未识别类型在类型收窄后的保护。
 * @param value 不可能到达的类型
 */
function assertNever(value: never): never {
  throw new Error(`[aichat] 未处理的块类型: ${String(value)}`);
}

/** 归约时的写入位置。stack 只记住还没闭合的折叠，不是流事件。 */
export interface PartCursor {
  blocks: ChatBlock[];
  stack: FoldNode[];
  statusText: string;
}

/**
 * 新建一棵空树。后续用 applyRawPart 往里写。
 */
export function createPartCursor(): PartCursor {
  return { blocks: [], stack: [], statusText: '' };
}

/**
 * 把一块协议写进已有的树。调用后这块原始数据不再保留。
 * @param cursor 当前树和未闭合折叠
 * @param part 刚解析出的一块
 */
export function applyRawPart(cursor: PartCursor, part: RawPart): void {
  /**
   * 当前写入层：栈顶折叠的 children，否则根。
   */
  const current = (): ChatBlock[] => {
    const top = cursor.stack[cursor.stack.length - 1];
    return top ? top.children : cursor.blocks;
  };

  switch (part.type) {
    case 'process':
      cursor.statusText = part.content;
      break;
    case 'text':
      appendText(current(), part.content);
      break;
    case 'foldStart': {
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
      current().push(fold);
      cursor.stack.push(fold);
      break;
    }
    case 'foldEnd': {
      const fold = cursor.stack.pop();
      if (!fold) {
        console.warn('[aichat] foldEnd 没有匹配的 foldStart');
        break;
      }
      const meta = parseFoldMeta(part.content, 'end');
      if (meta.title) fold.title = meta.title;
      fold.expanded = meta.expanded;
      if (meta.iconUrl) fold.iconUrl = meta.iconUrl;
      fold.closed = true;
      break;
    }
    case 'File': {
      const file = parseFile(part.content);
      if (file) current().push({ kind: 'file', file });
      break;
    }
    case 'recommend': {
      const items = parseRecommend(part.content);
      if (items.length > 0) current().push({ kind: 'recommend', items });
      break;
    }
    case 'confirmation': {
      const questions = parseQuestions(part.content);
      if (questions.length > 0) current().push({ kind: 'confirmation', questions });
      break;
    }
    default:
      assertNever(part.type);
  }
}

/**
 * 将一整段扁平块归约为树。历史这样用；流式应逐块 applyRawPart。
 * @param parts 按顺序排列的协议块
 */
export function reduceParts(parts: readonly RawPart[]): ReduceResult {
  const cursor = createPartCursor();
  for (const part of parts) applyRawPart(cursor, part);
  return { blocks: cursor.blocks, openDepth: cursor.stack.length, statusText: cursor.statusText };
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
