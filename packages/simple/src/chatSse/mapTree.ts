/**
 * 协议类型到片段树的映射。
 * 适配器只在当前这一枝里找：打开折叠后，下一包只看它的 children。
 * 没单独列出的 type 都落到 `*`，当成块。
 */

/** 一个协议节点落到片段树上的位置 */
export type MapPlace = 'markdown' | 'process' | 'tool' | 'block' | 'skip' | 'close';

/** 映射树的一枝 */
export interface MapNode {
  /** 协议 type。`*` 是当前这一枝里没写明的类型 */
  type: string;
  /**
   * 只对 foldStart 有意义。
   * 空字符串是普通折叠，think 是思考，button 是执行过程。
   */
  style?: string;
  place: MapPlace;
  /** 打开这一枝之后，后续的包只在这里面找 */
  children?: readonly MapNode[];
}

/** 思考或工具内部。不能再套过程 */
const LEAF_FOLD: readonly MapNode[] = [
  { type: 'text', place: 'markdown' },
  { type: 'foldEnd', place: 'close' },
  { type: '*', place: 'block' }
];

/** 外层任务折叠。里面可以再套一次思考或一个工具 */
const TASK_FOLD: readonly MapNode[] = [
  { type: 'text', place: 'markdown' },
  { type: 'foldStart', style: 'think', place: 'process', children: LEAF_FOLD },
  { type: 'foldStart', style: 'button', place: 'tool', children: LEAF_FOLD },
  { type: 'foldEnd', place: 'close' },
  { type: '*', place: 'block' }
];

/**
 * 根上的映射树。
 * 普通折叠、思考、执行过程是三枝，子树决定里面还能出现什么。
 */
export const MODAL_MAP: readonly MapNode[] = [
  { type: 'text', place: 'markdown' },
  { type: 'process', place: 'process' },
  { type: 'hidden', place: 'skip' },
  { type: 'foldEnd', place: 'close' },
  { type: 'foldStart', style: '', place: 'process', children: TASK_FOLD },
  { type: 'foldStart', style: 'think', place: 'process', children: LEAF_FOLD },
  { type: 'foldStart', style: 'button', place: 'tool', children: LEAF_FOLD },
  { type: '*', place: 'block' }
];

/**
 * 在当前这一枝里找协议节点。
 * foldStart 按 foldStyle 精确匹配，不会从 button 退回普通折叠。
 *
 * @param nodes 当前允许的子树
 * @param type 协议 type
 * @param style foldStyle。不是折叠时传空字符串
 * @returns 命中的一枝。没有时返回 null
 */
export function matchMap(
  nodes: readonly MapNode[],
  type: string,
  style = ''
): MapNode | null {
  const exact = nodes.find((node) => node.type === type && (node.style ?? '') === style);
  if (exact) {
    return exact;
  }
  if (style) {
    return null;
  }
  return nodes.find((node) => node.type === '*') ?? null;
}

/**
 * 把映射树画成缩进文本，给演示页看。
 *
 * @param nodes 当前层
 * @param depth 缩进
 * @returns 多行文本
 */
export function formatMap(nodes: readonly MapNode[] = MODAL_MAP, depth = 0): string {
  const pad = '  '.repeat(depth);
  return nodes
    .map((node) => {
      const style = node.style !== undefined ? ` [${node.style || '普通'}]` : '';
      const line = `${pad}${node.type}${style} → ${placeLabel(node)}`;
      return node.children ? `${line}\n${formatMap(node.children, depth + 1)}` : line;
    })
    .join('\n');
}

/**
 * 一枝在演示里的短名字。
 *
 * @param node 映射节点
 * @returns 中文落点
 */
function placeLabel(node: MapNode): string {
  switch (node.place) {
    case 'markdown':
      return '正文';
    case 'process':
      return node.children ? '容器过程' : '叶子过程，后来的替换前一条';
    case 'tool':
      return '工具';
    case 'block':
      return '块';
    case 'skip':
      return '不进树';
    case 'close':
      return '关闭当前这一枝';
    default: {
      const unexpected: never = node.place;
      console.error('[chat-sse] 未知映射落点', unexpected);
      return '';
    }
  }
}
