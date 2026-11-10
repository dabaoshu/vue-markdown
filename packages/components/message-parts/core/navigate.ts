import type { MessageDraft, Part } from './types';

/**
 * 索引里的一个节点。
 * `parentId` 为 null 表示它在根列表上。
 */
export interface IndexedNode {
  part: Part;
  parentId: string | null;
}

/** 一次事件开始时看到的写入位置 */
export interface Cursor {
  /** 当前可写的兄弟列表。栈损坏时为 null */
  list: readonly Part[] | null;
  /** 当前容器 id。根上为 null */
  parentId: string | null;
  /** 栈上已经打开的过程层数。工具和 block 不计入 */
  depth: number;
}

/**
 * 取节点的子列表。
 * `write` 是写入点，叶子过程和非容器 block 不能下钻。
 * `search` 还包含非容器 block 的 children，供按 id 查找。
 *
 * @param part 节点
 * @param access 写入或查找
 * @returns 子列表。没有这一层时返回 null
 */
export function childParts(
  part: Part,
  access: 'write' | 'search'
): readonly Part[] | null {
  switch (part.kind) {
    case 'markdown':
      return null;
    case 'process':
      return part.container ? part.children : null;
    case 'tool':
      return part.children;
    case 'block':
      if (access === 'write' && !part.container) {
        return null;
      }
      return part.children;
    default: {
      const unexpected: never = part;
      throw new Error(`[message-parts] 未知片段 ${String(unexpected)}`);
    }
  }
}

/**
 * 沿写入栈定位当前兄弟列表，并数过程层数。
 * 栈上的 id 必须是上一层的子节点，而且必须是写入点。
 *
 * @param draft 当前草稿
 * @param index 这份草稿的 id 索引
 * @returns 写入位置。栈对不上时 list 为 null
 */
export function locate(
  draft: MessageDraft,
  index: ReadonlyMap<string, IndexedNode>
): Cursor {
  let parentId: string | null = null;
  let depth = 0;
  let list: readonly Part[] = draft.parts;

  for (const id of draft.stack) {
    const entry = index.get(id);
    if (!entry || entry.parentId !== parentId) {
      return { list: null, parentId, depth };
    }
    if (entry.part.kind === 'process') {
      depth += 1;
    }
    const children = childParts(entry.part, 'write');
    if (!children) {
      return { list: null, parentId: id, depth };
    }
    list = children;
    parentId = id;
  }

  return { list, parentId, depth };
}

/**
 * 目标 id 是否还在写入栈上。
 *
 * @param stack 写入栈
 * @param id 容器或工具 id
 * @returns 是否存在
 */
export function isOnStack(stack: readonly string[], id: string): boolean {
  return stack.lastIndexOf(id) >= 0;
}
