import { childParts, type IndexedNode } from './navigate';
import type {
  BlockPart,
  MarkdownPart,
  MarkdownPhase,
  MessageDraft,
  MessageEvent,
  Part,
  ProcessPart,
  ProcessPhase,
  ToolPart,
  ToolPhase
} from './types';

/**
 * 不可变的文本分片。
 * 追加只挂一个新尾节点，读取时再拼成完整字符串并缓存。
 */
interface TextRope {
  chunk: string;
  prev: TextRope | null;
  length: number;
  cache: string | null;
}

/** 空文本。只读，追加时不会改它 */
const EMPTY_ROPE: TextRope = { chunk: '', prev: null, length: 0, cache: '' };

/** 每个草稿一份 id 索引。不放进公开类型，旧草稿的索引不会被后一次归约改掉 */
const indexes = new WeakMap<MessageDraft, Map<string, IndexedNode>>();

const markdownRopes = new WeakMap<MarkdownPart, TextRope>();
const toolRopes = new WeakMap<ToolPart, TextRope>();

/** 一次归约里的可编辑副本。数组和索引都是从入参拷出来的 */
export interface Edit {
  parts: Part[];
  stack: string[];
  nextId: number;
  index: Map<string, IndexedNode>;
  treeChanged: boolean;
  stackChanged: boolean;
}

/**
 * 创建空草稿，并挂上空索引。
 *
 * @returns 根列表为空、写入点在根上的草稿
 */
export function createIndexedDraft(): MessageDraft {
  const draft: MessageDraft = {
    parts: [],
    stack: [],
    nextId: 1,
    issues: []
  };
  indexes.set(draft, new Map());
  return draft;
}

/**
 * 坏事件只追加 issue。树、栈和索引都与入参共用。
 *
 * @param draft 当前草稿
 * @param event 被拒绝的事件
 * @param message 拒绝原因
 * @returns 下一份草稿
 */
export function withIssue(
  draft: MessageDraft,
  event: MessageEvent,
  message: string
): MessageDraft {
  const next: MessageDraft = {
    ...draft,
    issues: [...draft.issues, { event, message }]
  };
  const index = indexes.get(draft);
  if (index) {
    indexes.set(next, index);
  }
  return next;
}

/**
 * 按 id 取这份草稿里的节点。
 *
 * @param draft 当前草稿
 * @param id 片段 id
 * @returns 节点。没有时返回 null
 */
export function partById(draft: MessageDraft, id: string): Part | null {
  return getIndex(draft).get(id)?.part ?? null;
}

/**
 * 开始一次写入。索引是副本，入参草稿不会被改到。
 *
 * @param draft 当前草稿
 * @returns 可编辑副本
 */
export function beginEdit(draft: MessageDraft): Edit {
  return {
    parts: draft.parts,
    stack: draft.stack,
    nextId: draft.nextId,
    index: new Map(getIndex(draft)),
    treeChanged: false,
    stackChanged: false
  };
}

/**
 * 没有改动时返回入参本身，否则交出新草稿。
 *
 * @param draft 入参草稿
 * @param edit 本次写入
 * @returns 下一份草稿
 */
export function finishEdit(draft: MessageDraft, edit: Edit): MessageDraft {
  if (!edit.treeChanged && !edit.stackChanged) {
    return draft;
  }
  const next: MessageDraft = {
    parts: edit.treeChanged ? edit.parts : draft.parts,
    stack: edit.stackChanged ? edit.stack : draft.stack,
    nextId: edit.nextId,
    issues: draft.issues
  };
  indexes.set(next, edit.treeChanged ? edit.index : getIndex(draft));
  return next;
}

/**
 * 把栈换成新数组。不要直接 push 入参那份栈。
 *
 * @param edit 本次写入
 * @param stack 新栈
 */
export function setStack(edit: Edit, stack: string[]): void {
  edit.stack = stack;
  edit.stackChanged = true;
}

/**
 * 生成正文或叶子过程的 id。调用方占用了同名 id 时向后跳号。
 *
 * @param edit 本次写入
 * @param prefix id 前缀
 * @returns 新 id
 */
export function takeId(edit: Edit, prefix: 'md' | 'proc'): string {
  let serial = edit.nextId;
  let id = `${prefix}-${serial}`;
  while (edit.index.has(id)) {
    serial += 1;
    id = `${prefix}-${serial}`;
  }
  edit.nextId = serial + 1;
  return id;
}

/**
 * 新建一段正文。文本先按分片保存。
 *
 * @param id 片段 id
 * @param text 这一段的初始文本
 * @param phase 是否还在接收追加
 * @param data 自定义数据。缺省为 undefined
 * @returns 正文节点
 */
export function createMarkdown(
  id: string,
  text: string,
  phase: MarkdownPhase,
  data?: unknown
): MarkdownPart {
  return makeMarkdown(id, ropeFromString(text), phase, data);
}

/**
 * 在已有正文后追加一块，不拼接旧字符串。
 *
 * @param part 原来的正文
 * @param text 新的一块。调用方保证非空
 * @param data 这次要留下的自定义数据。继续追加时由调用方决定是替换还是沿用
 * @returns 新的正文节点，id 不变
 */
export function appendMarkdown(part: MarkdownPart, text: string, data: unknown): MarkdownPart {
  return makeMarkdown(part.id, appendRope(ropeOfMarkdown(part), text), part.phase, data);
}

/**
 * 只改正文阶段，分片原样沿用。
 *
 * @param part 原来的正文
 * @param phase 新阶段
 * @returns 阶段没变时返回原节点
 */
export function patchMarkdown(part: MarkdownPart, phase: MarkdownPhase): MarkdownPart {
  if (part.phase === phase) {
    return part;
  }
  return makeMarkdown(part.id, ropeOfMarkdown(part), phase, part.data);
}

/**
 * 新建过程。叶子和容器都走这里。
 *
 * @param id 片段 id
 * @param text 标题
 * @param phase 阶段
 * @param container 是否成为写入点
 * @param children 子节点
 * @param data 自定义数据。缺省为 undefined
 * @returns 过程节点
 */
export function createProcess(
  id: string,
  text: string,
  phase: ProcessPhase,
  container: boolean,
  children: Part[],
  data?: unknown
): ProcessPart {
  return { kind: 'process', id, text, phase, container, children, data };
}

/**
 * 替换过程的标题、阶段或子列表。没变的字段保持原引用。
 *
 * @param part 原过程
 * @param patch 要改的字段
 * @returns 有变化时返回新节点
 */
export function patchProcess(
  part: ProcessPart,
  patch: { text?: string; phase?: ProcessPhase; children?: Part[] }
): ProcessPart {
  const text = patch.text ?? part.text;
  const phase = patch.phase ?? part.phase;
  const children = patch.children ?? part.children;
  if (text === part.text && phase === part.phase && children === part.children) {
    return part;
  }
  return {
    kind: 'process',
    id: part.id,
    text,
    phase,
    container: part.container,
    children,
    data: part.data
  };
}

/**
 * 新建工具。参数从空分片开始。
 *
 * @param id 调用 id
 * @param name 工具名
 * @param data 自定义数据。缺省为 undefined
 * @returns 阶段为 pending 的工具
 */
export function createTool(id: string, name: string, data?: unknown): ToolPart {
  return makeTool(id, name, EMPTY_ROPE, 'pending', null, [], data);
}

/**
 * 改工具的阶段、错误、子列表，或追加一块参数。
 *
 * @param part 原工具
 * @param patch 要改的字段。`error` 只有出现在 patch 里才覆盖
 * @returns 有变化时返回新节点
 */
export function patchTool(
  part: ToolPart,
  patch: {
    phase?: ToolPhase;
    error?: string | null;
    children?: Part[];
    inputAppend?: string;
  }
): ToolPart {
  const phase = patch.phase ?? part.phase;
  const error = 'error' in patch ? patch.error ?? null : part.error;
  const children = patch.children ?? part.children;
  const prevRope = ropeOfTool(part);
  const rope = patch.inputAppend ? appendRope(prevRope, patch.inputAppend) : prevRope;
  if (phase === part.phase && error === part.error && children === part.children && rope === prevRope) {
    return part;
  }
  return makeTool(part.id, part.name, rope, phase, error, children, part.data);
}

/**
 * 新建宿主 block。
 *
 * @param id 片段 id
 * @param type 宿主类型
 * @param container 是否成为写入点
 * @param data 初始数据。缺省为 undefined，之后仍可由 block.data 替换
 * @returns 打开的 block
 */
export function createBlock(
  id: string,
  type: string,
  container: boolean,
  data?: unknown
): BlockPart {
  return {
    kind: 'block',
    id,
    type,
    data,
    phase: 'open',
    container,
    children: []
  };
}

/**
 * 替换 block 的 data、阶段或子列表。`data` 只有出现在 patch 里才覆盖。
 *
 * @param part 原 block
 * @param patch 要改的字段
 * @returns 有变化时返回新节点
 */
export function patchBlock(
  part: BlockPart,
  patch: { data?: unknown; phase?: 'open' | 'closed'; children?: Part[] }
): BlockPart {
  const data = 'data' in patch ? patch.data : part.data;
  const phase = patch.phase ?? part.phase;
  const children = patch.children ?? part.children;
  if (data === part.data && phase === part.phase && children === part.children) {
    return part;
  }
  return {
    kind: 'block',
    id: part.id,
    type: part.type,
    data,
    phase,
    container: part.container,
    children
  };
}

/**
 * 收束列表末尾还开着的正文。
 *
 * @param list 当前兄弟列表
 * @returns 新列表。末尾没有打开的正文时返回 null
 */
export function closeOpenMarkdown(list: readonly Part[]): Part[] | null {
  const last = list[list.length - 1];
  if (!last || last.kind !== 'markdown' || last.phase !== 'open') {
    return null;
  }
  const next = list.slice();
  next[next.length - 1] = patchMarkdown(last, 'closed');
  return next;
}

/**
 * 把一个节点装回树上，只复制它到根的那条路径。
 *
 * @param edit 本次写入
 * @param id 目标 id
 * @param next 新节点
 */
export function installPart(edit: Edit, id: string, next: Part): void {
  const entry = edit.index.get(id);
  if (!entry) {
    throw new Error(`[message-parts] 索引缺少 ${id}`);
  }
  const prevKids = childParts(entry.part, 'search');
  bubble(edit, id, next);
  const nextKids = childParts(next, 'search');
  if (prevKids !== nextKids) {
    syncList(edit.index, id, prevKids ?? [], nextKids ?? []);
  }
}

/**
 * 替换当前写入点的整份兄弟列表。
 *
 * @param edit 本次写入
 * @param parentId 容器 id。根上为 null
 * @param next 新的兄弟列表
 */
export function installList(edit: Edit, parentId: string | null, next: Part[]): void {
  if (parentId === null) {
    syncList(edit.index, null, edit.parts, next);
    edit.parts = next;
    edit.treeChanged = true;
    return;
  }
  const parent = edit.index.get(parentId)?.part;
  if (!parent) {
    throw new Error(`[message-parts] 索引缺少 ${parentId}`);
  }
  installPart(edit, parentId, replaceChildren(parent, next));
}

/**
 * 收束整棵树里打开的正文，并把 block 标为 closed。
 * 过程和工具的阶段不动。没变化的节点保持原引用。
 *
 * @param parts 某一层兄弟
 * @returns 有变化时是新数组，否则是入参
 */
export function sealParts(parts: readonly Part[]): Part[] {
  let next: Part[] | null = null;
  for (let index = 0; index < parts.length; index += 1) {
    const current = parts[index];
    const sealed = sealPart(current);
    if (sealed !== current) {
      if (!next) {
        next = parts.slice(0, index);
      }
      next.push(sealed);
    } else if (next) {
      next.push(current);
    }
  }
  return next ?? (parts as Part[]);
}

/**
 * 为一份新草稿挂上索引。整树重建时用，例如 turn.close。
 *
 * @param draft 新草稿
 * @param index 与 parts 对应的索引。传 null 时从树上重建
 */
export function linkIndex(draft: MessageDraft, index: Map<string, IndexedNode> | null): void {
  indexes.set(draft, index ?? buildIndex(draft.parts));
}

/**
 * 取已有索引。没有时从树上建一份并记住。
 *
 * @param draft 草稿
 * @returns 这份草稿的索引
 */
export function getIndex(draft: MessageDraft): Map<string, IndexedNode> {
  const found = indexes.get(draft);
  if (found) {
    return found;
  }
  const built = buildIndex(draft.parts);
  indexes.set(draft, built);
  return built;
}

/**
 * 从根走到叶子，记下每个 id 的父节点。
 *
 * @param parts 根列表
 * @returns 新索引
 */
function buildIndex(parts: readonly Part[]): Map<string, IndexedNode> {
  const index = new Map<string, IndexedNode>();
  const walk = (list: readonly Part[], parentId: string | null): void => {
    for (const part of list) {
      index.set(part.id, { part, parentId });
      const children = childParts(part, 'search');
      if (children) {
        walk(children, part.id);
      }
    }
  };
  walk(parts, null);
  return index;
}

/**
 * 把新节点换上，并逐层复制祖先。兄弟节点保持原引用。
 *
 * @param edit 本次写入
 * @param id 起始节点
 * @param part 新的起始节点
 */
function bubble(edit: Edit, id: string, part: Part): void {
  let currentId: string | null = id;
  let current = part;
  while (currentId) {
    const entry = edit.index.get(currentId);
    if (!entry) {
      throw new Error(`[message-parts] 索引缺少 ${currentId}`);
    }
    const parentId = entry.parentId;
    edit.index.set(currentId, { part: current, parentId });
    if (parentId === null) {
      const list = edit.parts.slice();
      const at = list.findIndex((item) => item.id === currentId);
      if (at < 0) {
        throw new Error(`[message-parts] 根上找不到 ${currentId}`);
      }
      list[at] = current;
      edit.parts = list;
      edit.treeChanged = true;
      return;
    }
    const parent = edit.index.get(parentId)?.part;
    if (!parent) {
      throw new Error(`[message-parts] 索引缺少 ${parentId}`);
    }
    const siblings = (childParts(parent, 'search') ?? []).slice();
    const at = siblings.findIndex((item) => item.id === currentId);
    if (at < 0) {
      throw new Error(`[message-parts] 父节点找不到 ${currentId}`);
    }
    siblings[at] = current;
    current = replaceChildren(parent, siblings);
    currentId = parentId;
  }
}

/**
 * 让索引和一份新的兄弟列表对齐。只处理增删和换过对象的节点。
 *
 * @param index 本次写入的索引
 * @param parentId 这些节点的父 id
 * @param prev 旧列表
 * @param next 新列表
 */
function syncList(
  index: Map<string, IndexedNode>,
  parentId: string | null,
  prev: readonly Part[],
  next: readonly Part[]
): void {
  if (prev === next) {
    return;
  }
  const nextIds = new Set<string>();
  for (const part of next) {
    nextIds.add(part.id);
  }
  for (const part of prev) {
    if (!nextIds.has(part.id)) {
      removeSubtree(index, part);
    }
  }
  for (const part of next) {
    const old = index.get(part.id);
    if (!old) {
      addSubtree(index, part, parentId);
      continue;
    }
    if (old.part === part && old.parentId === parentId) {
      continue;
    }
    index.set(part.id, { part, parentId });
    const oldKids = childParts(old.part, 'search') ?? [];
    const newKids = childParts(part, 'search') ?? [];
    if (oldKids !== newKids) {
      syncList(index, part.id, oldKids, newKids);
    }
  }
}

/**
 * 把一棵子树登记进索引。
 *
 * @param index 索引
 * @param part 子树根
 * @param parentId 父 id
 */
function addSubtree(
  index: Map<string, IndexedNode>,
  part: Part,
  parentId: string | null
): void {
  index.set(part.id, { part, parentId });
  const children = childParts(part, 'search');
  if (!children) {
    return;
  }
  for (const child of children) {
    addSubtree(index, child, part.id);
  }
}

/**
 * 从索引摘掉一棵子树。不改节点本身。
 *
 * @param index 索引
 * @param part 子树根
 */
function removeSubtree(index: Map<string, IndexedNode>, part: Part): void {
  index.delete(part.id);
  const children = childParts(part, 'search');
  if (!children) {
    return;
  }
  for (const child of children) {
    removeSubtree(index, child);
  }
}

/**
 * 换成一份新的子列表，其它字段沿用。
 *
 * @param part 父节点
 * @param children 新的子列表
 * @returns 新父节点。markdown 没有子列表，原样返回
 */
function replaceChildren(part: Part, children: Part[]): Part {
  switch (part.kind) {
    case 'process':
      return patchProcess(part, { children });
    case 'tool':
      return patchTool(part, { children });
    case 'block':
      return patchBlock(part, { children });
    case 'markdown':
      return part;
    default: {
      const unexpected: never = part;
      throw new Error(`[message-parts] 未知片段 ${String(unexpected)}`);
    }
  }
}

/**
 * 收束一个节点。过程和工具只下钻，不改自己的阶段。
 *
 * @param part 原节点
 * @returns 有变化时返回新节点
 */
function sealPart(part: Part): Part {
  switch (part.kind) {
    case 'markdown':
      return patchMarkdown(part, 'closed');
    case 'process': {
      const children = sealParts(part.children);
      return children === part.children ? part : patchProcess(part, { children });
    }
    case 'tool': {
      const children = sealParts(part.children);
      return children === part.children ? part : patchTool(part, { children });
    }
    case 'block': {
      const children = sealParts(part.children);
      if (part.phase === 'closed' && children === part.children) {
        return part;
      }
      return patchBlock(part, { phase: 'closed', children });
    }
    default: {
      const unexpected: never = part;
      throw new Error(`[message-parts] 未知片段 ${String(unexpected)}`);
    }
  }
}

/**
 * 把一整段文本收成一个分片。空文本共用 EMPTY_ROPE。
 *
 * @param text 完整文本
 * @returns 分片链的尾节点
 */
function ropeFromString(text: string): TextRope {
  if (text === '') {
    return EMPTY_ROPE;
  }
  return { chunk: text, prev: null, length: text.length, cache: text };
}

/**
 * 在分片链后挂一块新文本。
 *
 * @param rope 原尾节点
 * @param text 新的一块
 * @returns 新尾节点。空文本返回原节点
 */
function appendRope(rope: TextRope, text: string): TextRope {
  if (text === '') {
    return rope;
  }
  if (rope.length === 0) {
    return { chunk: text, prev: null, length: text.length, cache: null };
  }
  return { chunk: text, prev: rope, length: rope.length + text.length, cache: null };
}

/**
 * 拼出完整字符串。同一条分片链只拼一次。
 *
 * @param rope 尾节点
 * @returns 完整文本
 */
function readRope(rope: TextRope): string {
  if (rope.cache != null) {
    return rope.cache;
  }
  const pieces: string[] = [];
  let current: TextRope | null = rope;
  while (current && current.length > 0) {
    pieces.push(current.chunk);
    current = current.prev;
  }
  pieces.reverse();
  rope.cache = pieces.join('');
  return rope.cache;
}

/**
 * 正文节点。`text` 在读取时才拼好。
 *
 * @param id 片段 id
 * @param rope 文本分片
 * @param phase 阶段
 * @param data 自定义数据
 * @returns 正文节点
 */
function makeMarkdown(
  id: string,
  rope: TextRope,
  phase: MarkdownPhase,
  data: unknown
): MarkdownPart {
  const part: MarkdownPart = {
    kind: 'markdown',
    id,
    phase,
    data,
    get text() {
      return readRope(rope);
    }
  };
  markdownRopes.set(part, rope);
  return part;
}

/**
 * 工具节点。`input` 在读取时才拼好。
 *
 * @param id 调用 id
 * @param name 工具名
 * @param rope 参数分片
 * @param phase 阶段
 * @param error 失败原因
 * @param children 子节点
 * @param data 自定义数据
 * @returns 工具节点
 */
function makeTool(
  id: string,
  name: string,
  rope: TextRope,
  phase: ToolPhase,
  error: string | null,
  children: Part[],
  data: unknown
): ToolPart {
  const part: ToolPart = {
    kind: 'tool',
    id,
    name,
    phase,
    error,
    children,
    data,
    get input() {
      return readRope(rope);
    }
  };
  toolRopes.set(part, rope);
  return part;
}

/**
 * 取正文分片。手写的普通对象退回用 `text` 现拼。
 *
 * @param part 正文节点
 * @returns 分片链
 */
function ropeOfMarkdown(part: MarkdownPart): TextRope {
  return markdownRopes.get(part) ?? ropeFromString(part.text);
}

/**
 * 取工具参数分片。手写的普通对象退回用 `input` 现拼。
 *
 * @param part 工具节点
 * @returns 分片链
 */
function ropeOfTool(part: ToolPart): TextRope {
  return toolRopes.get(part) ?? ropeFromString(part.input);
}
