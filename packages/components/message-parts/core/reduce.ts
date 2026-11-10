import { isOnStack, locate, type Cursor } from './navigate';
import {
  appendMarkdown,
  beginEdit,
  closeOpenMarkdown,
  createBlock,
  createIndexedDraft,
  createMarkdown,
  createProcess,
  createTool,
  finishEdit,
  getIndex,
  installList,
  installPart,
  linkIndex,
  partById,
  patchBlock,
  patchProcess,
  patchTool,
  sealParts,
  setStack,
  takeId,
  withIssue,
  type Edit
} from './persist';
import type {
  MessageDraft,
  MessageEvent,
  Part,
  ProcessPart,
  ReducerOptions
} from './types';

/**
 * 创建空草稿。
 *
 * @returns 根列表为空、写入点在根上的草稿
 */
export function createMessageDraft(): MessageDraft {
  return createIndexedDraft();
}

/**
 * 用一个事件推出下一份草稿。不修改入参。
 * 空追加、没有对象的 break / remove 原样返回。
 * 坏事件只追加 issues，树和栈不动。
 *
 * @param draft 当前草稿
 * @param event 一条库事件
 * @param options 关闭工具时是否把未完成视为成功
 * @returns 下一份草稿
 */
export function reduceMessage(
  draft: MessageDraft,
  event: MessageEvent,
  options?: ReducerOptions
): MessageDraft {
  const cursor = locate(draft, getIndex(draft));
  switch (event.type) {
    case 'markdown.append':
      return appendText(draft, cursor, event);
    case 'markdown.break':
      return breakMarkdown(draft, cursor);
    case 'process.set':
      return pushLeafProcess(draft, cursor, event);
    case 'process.open':
      return openProcess(draft, cursor, event);
    case 'process.settle':
      return settleProcesses(draft, cursor, event);
    case 'process.remove':
      return removeProcesses(draft, cursor);
    case 'process.close':
      return closeProcess(draft, cursor, event);
    case 'tool.open':
      return openTool(draft, cursor, event);
    case 'tool.input':
      return appendToolInput(draft, event);
    case 'tool.phase':
      return setToolPhase(draft, event);
    case 'tool.close':
      return closeTool(draft, cursor, event, options);
    case 'block.open':
      return openBlock(draft, cursor, event);
    case 'block.data':
      return setBlockData(draft, event);
    case 'block.close':
      return closeBlock(draft, cursor, event);
    case 'turn.close':
      return closeTurn(draft);
    default: {
      const unexpected: never = event;
      return withIssue(draft, unexpected as MessageEvent, '无法识别的事件');
    }
  }
}

/**
 * 按顺序折叠事件。
 *
 * @param events 已决定好的事件
 * @param options 传给每一步的选项
 * @returns 最后一份草稿
 */
export function reduceMessages(
  events: readonly MessageEvent[],
  options?: ReducerOptions
): MessageDraft {
  return events.reduce(
    (draft, event) => reduceMessage(draft, event, options),
    createMessageDraft()
  );
}

/**
 * 向当前写入点追加正文。末尾已打开则延着同一段写，否则新开一段。
 * 事件带了 data 就写到这段正文上，没带则沿用原值。
 *
 * @param draft 当前草稿
 * @param cursor 写入位置
 * @param event 追加事件。空文本忽略，data 也不改
 * @returns 下一份草稿
 */
function appendText(
  draft: MessageDraft,
  cursor: Cursor,
  event: Extract<MessageEvent, { type: 'markdown.append' }>
): MessageDraft {
  if (event.text === '') {
    return draft;
  }
  if (!cursor.list) {
    return withIssue(draft, event, '写入点失效');
  }
  const edit = beginEdit(draft);
  const last = cursor.list[cursor.list.length - 1];
  if (last && last.kind === 'markdown' && last.phase === 'open') {
    const next = cursor.list.slice();
    const data = 'data' in event ? event.data : last.data;
    next[next.length - 1] = appendMarkdown(last, event.text, data);
    installList(edit, cursor.parentId, next);
  } else {
    pushPart(edit, cursor, createMarkdown(takeId(edit, 'md'), event.text, 'open', event.data));
  }
  return finishEdit(draft, edit);
}

/**
 * 收束当前写入点末尾打开的正文。
 *
 * @param draft 当前草稿
 * @param cursor 写入位置
 * @returns 下一份草稿。没有可收束的正文时返回入参
 */
function breakMarkdown(draft: MessageDraft, cursor: Cursor): MessageDraft {
  if (!cursor.list) {
    return draft;
  }
  const next = closeOpenMarkdown(cursor.list);
  if (!next) {
    return draft;
  }
  const edit = beginEdit(draft);
  installList(edit, cursor.parentId, next);
  return finishEdit(draft, edit);
}

/**
 * 在当前容器新增一条 active 叶子过程。
 *
 * @param draft 当前草稿
 * @param cursor 写入位置
 * @param event 叶子过程事件
 * @returns 下一份草稿
 */
function pushLeafProcess(
  draft: MessageDraft,
  cursor: Cursor,
  event: Extract<MessageEvent, { type: 'process.set' }>
): MessageDraft {
  if (!cursor.list) {
    return withIssue(draft, event, '写入点失效');
  }
  if (cursor.depth >= 2) {
    return withIssue(draft, event, '过程只能嵌套一层');
  }
  const edit = beginEdit(draft);
  pushPart(
    edit,
    cursor,
    createProcess(takeId(edit, 'proc'), event.text, 'active', false, [], event.data)
  );
  return finishEdit(draft, edit);
}

/**
 * 打开容器过程并压成写入点。
 *
 * @param draft 当前草稿
 * @param cursor 写入位置
 * @param event 打开事件
 * @returns 下一份草稿
 */
function openProcess(
  draft: MessageDraft,
  cursor: Cursor,
  event: Extract<MessageEvent, { type: 'process.open' }>
): MessageDraft {
  if (!event.id) {
    return withIssue(draft, event, '缺少 id');
  }
  if (partById(draft, event.id)) {
    return withIssue(draft, event, `id 已存在：${event.id}`);
  }
  if (!cursor.list) {
    return withIssue(draft, event, '写入点失效');
  }
  if (cursor.depth >= 2) {
    return withIssue(draft, event, '过程只能嵌套一层');
  }
  const edit = beginEdit(draft);
  pushPart(edit, cursor, createProcess(event.id, event.text, 'active', true, [], event.data));
  setStack(edit, [...edit.stack, event.id]);
  return finishEdit(draft, edit);
}

/**
 * 把当前容器里的 active 过程标为 settled。
 *
 * @param draft 当前草稿
 * @param cursor 写入位置
 * @param event 原事件，拒绝时原样记入 issue
 * @returns 下一份草稿
 */
function settleProcesses(
  draft: MessageDraft,
  cursor: Cursor,
  event: MessageEvent
): MessageDraft {
  if (!cursor.list || !cursor.list.some(isActiveProcess)) {
    return withIssue(draft, event, '当前容器没有活动过程');
  }
  const next = cursor.list.map((part) =>
    isActiveProcess(part) ? patchProcess(part, { phase: 'settled' }) : part
  );
  const edit = beginEdit(draft);
  installList(edit, cursor.parentId, next);
  return finishEdit(draft, edit);
}

/**
 * 删掉当前容器里的 active 过程。没有则忽略。
 *
 * @param draft 当前草稿
 * @param cursor 写入位置
 * @returns 下一份草稿
 */
function removeProcesses(draft: MessageDraft, cursor: Cursor): MessageDraft {
  if (!cursor.list || !cursor.list.some(isActiveProcess)) {
    return draft;
  }
  const next = cursor.list.filter((part) => !isActiveProcess(part));
  const edit = beginEdit(draft);
  installList(edit, cursor.parentId, next);
  return finishEdit(draft, edit);
}

/**
 * 离开过程。容器必须在栈上，叶子只改自己。
 *
 * @param draft 当前草稿
 * @param cursor 写入位置
 * @param event 关闭事件
 * @returns 下一份草稿
 */
function closeProcess(
  draft: MessageDraft,
  cursor: Cursor,
  event: Extract<MessageEvent, { type: 'process.close' }>
): MessageDraft {
  const part = partById(draft, event.id);
  if (!part || part.kind !== 'process') {
    return withIssue(draft, event, `找不到过程：${event.id}`);
  }
  if (!part.container) {
    return settleLeaf(draft, part, event.text);
  }
  if (!isOnStack(draft.stack, event.id)) {
    return withIssue(draft, event, `过程不在写入栈上：${event.id}`);
  }
  if (!cursor.list) {
    return withIssue(draft, event, '写入点失效');
  }
  const edit = beginEdit(draft);
  popThrough(edit, event.id, event);
  return finishEdit(draft, edit);
}

/**
 * 打开工具并压成写入点。
 *
 * @param draft 当前草稿
 * @param cursor 写入位置
 * @param event 打开事件
 * @returns 下一份草稿
 */
function openTool(
  draft: MessageDraft,
  cursor: Cursor,
  event: Extract<MessageEvent, { type: 'tool.open' }>
): MessageDraft {
  if (!event.id) {
    return withIssue(draft, event, '缺少 id');
  }
  if (partById(draft, event.id)) {
    return withIssue(draft, event, `id 已存在：${event.id}`);
  }
  if (!cursor.list) {
    return withIssue(draft, event, '写入点失效');
  }
  const edit = beginEdit(draft);
  pushPart(edit, cursor, createTool(event.id, event.name, event.data));
  setStack(edit, [...edit.stack, event.id]);
  return finishEdit(draft, edit);
}

/**
 * 向指定工具追加一块参数。
 *
 * @param draft 当前草稿
 * @param event 输入事件
 * @returns 下一份草稿
 */
function appendToolInput(
  draft: MessageDraft,
  event: Extract<MessageEvent, { type: 'tool.input' }>
): MessageDraft {
  if (event.text === '') {
    return draft;
  }
  const part = partById(draft, event.id);
  if (!part || part.kind !== 'tool') {
    return withIssue(draft, event, `找不到工具：${event.id}`);
  }
  const edit = beginEdit(draft);
  installPart(edit, event.id, patchTool(part, { inputAppend: event.text }));
  return finishEdit(draft, edit);
}

/**
 * 改指定工具的阶段。失败时写下 error，其它阶段清空。
 *
 * @param draft 当前草稿
 * @param event 阶段事件
 * @returns 下一份草稿
 */
function setToolPhase(
  draft: MessageDraft,
  event: Extract<MessageEvent, { type: 'tool.phase' }>
): MessageDraft {
  const part = partById(draft, event.id);
  if (!part || part.kind !== 'tool') {
    return withIssue(draft, event, `找不到工具：${event.id}`);
  }
  const error = event.phase === 'failed' ? event.error ?? '' : null;
  const next = patchTool(part, { phase: event.phase, error });
  if (next === part) {
    return draft;
  }
  const edit = beginEdit(draft);
  installPart(edit, event.id, next);
  return finishEdit(draft, edit);
}

/**
 * 离开工具。目标必须在栈上。成功语义只作用于这次关闭的工具。
 *
 * @param draft 当前草稿
 * @param cursor 写入位置
 * @param event 关闭事件
 * @param options 关闭时是否把未完成视为成功
 * @returns 下一份草稿
 */
function closeTool(
  draft: MessageDraft,
  cursor: Cursor,
  event: Extract<MessageEvent, { type: 'tool.close' }>,
  options: ReducerOptions | undefined
): MessageDraft {
  const part = partById(draft, event.id);
  if (!part || part.kind !== 'tool') {
    return withIssue(draft, event, `找不到工具：${event.id}`);
  }
  if (!isOnStack(draft.stack, event.id)) {
    return withIssue(draft, event, `工具不在写入栈上：${event.id}`);
  }
  if (!cursor.list) {
    return withIssue(draft, event, '写入点失效');
  }
  const edit = beginEdit(draft);
  popThrough(edit, event.id, event, options);
  return finishEdit(draft, edit);
}

/**
 * 打开宿主 block。容器会压成写入点。
 *
 * @param draft 当前草稿
 * @param cursor 写入位置
 * @param event 打开事件
 * @returns 下一份草稿
 */
function openBlock(
  draft: MessageDraft,
  cursor: Cursor,
  event: Extract<MessageEvent, { type: 'block.open' }>
): MessageDraft {
  if (!event.id) {
    return withIssue(draft, event, '缺少 id');
  }
  if (partById(draft, event.id)) {
    return withIssue(draft, event, `id 已存在：${event.id}`);
  }
  if (!cursor.list) {
    return withIssue(draft, event, '写入点失效');
  }
  const container = event.container === true;
  const edit = beginEdit(draft);
  pushPart(edit, cursor, createBlock(event.id, event.blockType, container, event.data));
  if (container) {
    setStack(edit, [...edit.stack, event.id]);
  }
  return finishEdit(draft, edit);
}

/**
 * 整包替换 block 的 data。
 *
 * @param draft 当前草稿
 * @param event 数据事件
 * @returns 下一份草稿
 */
function setBlockData(
  draft: MessageDraft,
  event: Extract<MessageEvent, { type: 'block.data' }>
): MessageDraft {
  const part = partById(draft, event.id);
  if (!part || part.kind !== 'block') {
    return withIssue(draft, event, `找不到 block：${event.id}`);
  }
  const next = patchBlock(part, { data: event.data });
  if (next === part) {
    return draft;
  }
  const edit = beginEdit(draft);
  installPart(edit, event.id, next);
  return finishEdit(draft, edit);
}

/**
 * 关闭 block。容器必须在栈上，非容器只改阶段。
 *
 * @param draft 当前草稿
 * @param cursor 写入位置
 * @param event 关闭事件
 * @returns 下一份草稿
 */
function closeBlock(
  draft: MessageDraft,
  cursor: Cursor,
  event: Extract<MessageEvent, { type: 'block.close' }>
): MessageDraft {
  const part = partById(draft, event.id);
  if (!part || part.kind !== 'block') {
    return withIssue(draft, event, `找不到 block：${event.id}`);
  }
  if (!part.container) {
    if (part.phase === 'closed') {
      return draft;
    }
    const edit = beginEdit(draft);
    installPart(edit, event.id, patchBlock(part, { phase: 'closed' }));
    return finishEdit(draft, edit);
  }
  if (!isOnStack(draft.stack, event.id)) {
    return withIssue(draft, event, `block 不在写入栈上：${event.id}`);
  }
  if (!cursor.list) {
    return withIssue(draft, event, '写入点失效');
  }
  const edit = beginEdit(draft);
  popThrough(edit, event.id, event);
  return finishEdit(draft, edit);
}

/**
 * 收束整轮：正文关掉，block 标为 closed，清空写入栈。
 * 不改过程阶段，也不改工具阶段。
 *
 * @param draft 当前草稿
 * @returns 下一份草稿
 */
function closeTurn(draft: MessageDraft): MessageDraft {
  const parts = sealParts(draft.parts);
  if (parts === draft.parts && draft.stack.length === 0) {
    return draft;
  }
  const next: MessageDraft = {
    parts,
    stack: [],
    nextId: draft.nextId,
    issues: draft.issues
  };
  linkIndex(next, parts === draft.parts ? getIndex(draft) : null);
  return next;
}

/**
 * 先收束末尾正文，再把节点接到当前列表。
 *
 * @param edit 本次写入
 * @param cursor 写入位置。调用方保证 list 存在
 * @param part 新节点
 */
function pushPart(edit: Edit, cursor: Cursor, part: Part): void {
  const list = cursor.list;
  if (!list) {
    return;
  }
  const next = closeOpenMarkdown(list) ?? list.slice();
  next.push(part);
  installList(edit, cursor.parentId, next);
}

/**
 * 叶子过程不在栈上，只把它标为 settled。
 *
 * @param draft 当前草稿
 * @param part 叶子过程
 * @param text 有值时替换标题
 * @returns 下一份草稿
 */
function settleLeaf(draft: MessageDraft, part: ProcessPart, text: string | undefined): MessageDraft {
  const nextText = text !== undefined ? text : part.text;
  const next = patchProcess(part, { phase: 'settled', text: nextText });
  if (next === part) {
    return draft;
  }
  const edit = beginEdit(draft);
  installPart(edit, part.id, next);
  return finishEdit(draft, edit);
}

/**
 * 从栈顶弹到目标之外。
 * 容器过程改为 settled，block 改为 closed，工具只离开写入点。
 *
 * @param edit 本次写入
 * @param targetId 要离开的 id
 * @param event 触发这次弹栈的关闭事件
 * @param options 仅 tool.close 会用到成功语义
 */
function popThrough(
  edit: Edit,
  targetId: string,
  event: Extract<MessageEvent, { type: 'process.close' | 'tool.close' | 'block.close' }>,
  options?: ReducerOptions
): void {
  const at = edit.stack.lastIndexOf(targetId);
  for (let index = edit.stack.length - 1; index >= at; index -= 1) {
    const id = edit.stack[index];
    sealFrame(edit, id, id === targetId, event, options);
  }
  setStack(edit, edit.stack.slice(0, at));
}

/**
 * 离开栈上的一层：收束它里面打开的正文，并按种类改阶段。
 *
 * @param edit 本次写入
 * @param id 这一层的 id
 * @param isTarget 是不是这次事件点名的那一层
 * @param event 关闭事件
 * @param options 工具成功语义
 */
function sealFrame(
  edit: Edit,
  id: string,
  isTarget: boolean,
  event: Extract<MessageEvent, { type: 'process.close' | 'tool.close' | 'block.close' }>,
  options: ReducerOptions | undefined
): void {
  const current = edit.index.get(id)?.part;
  if (!current) {
    return;
  }
  const writable = current.kind === 'markdown' ? null : current.children;
  const closed = writable ? closeOpenMarkdown(writable) : null;
  if (current.kind === 'process') {
    const text = isTarget && event.type === 'process.close' && event.text !== undefined
      ? event.text
      : current.text;
    const next = patchProcess(current, {
      phase: 'settled',
      text,
      children: closed ?? current.children
    });
    if (next !== current) {
      installPart(edit, id, next);
    }
    return;
  }
  if (current.kind === 'block') {
    const next = patchBlock(current, {
      phase: 'closed',
      children: closed ?? current.children
    });
    if (next !== current) {
      installPart(edit, id, next);
    }
    return;
  }
  if (current.kind === 'tool') {
    const succeed = isTarget
      && event.type === 'tool.close'
      && options?.closeImpliesSuccess === true
      && (current.phase === 'pending' || current.phase === 'running');
    const next = patchTool(current, {
      phase: succeed ? 'succeeded' : current.phase,
      error: succeed ? null : current.error,
      children: closed ?? current.children
    });
    if (next !== current) {
      installPart(edit, id, next);
    }
  }
}

/**
 * 是不是还会被 remove / settle 扫到的过程。
 *
 * @param part 兄弟节点
 * @returns 是否为 active 过程
 */
function isActiveProcess(part: Part): part is ProcessPart {
  return part.kind === 'process' && part.phase === 'active';
}
