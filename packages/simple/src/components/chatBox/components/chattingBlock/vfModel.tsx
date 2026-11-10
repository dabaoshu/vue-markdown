/**
 * 助手回复的纯计算。不持有界面状态。
 */
import type { ChatBlock, FoldNode } from '../../../../aichat/data/types';

/** 流式外观的四个阶段，和源页状态条一致。 */
export type VfPhase = 'preparing' | 'executing' | 'thinking' | 'done';

/**
 * 把毫秒收成源页的「N分钟N秒」。
 * @param ms 经过的毫秒
 */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}分钟${total % 60}秒`;
}

/**
 * 拼出折叠里的正文。
 * @param block 折叠节点
 */
export function foldText(block: FoldNode): string {
  let text = '';
  for (const child of block.children) {
    if (child.kind === 'text') text += child.content;
  }
  return text;
}

/**
 * 找到任务折叠和它里面的思考折叠。
 * @param blocks 根层块
 */
export function findLayers(blocks: readonly ChatBlock[]): { task: FoldNode | null; think: FoldNode | null } {
  const task = blocks.find((block): block is FoldNode => block.kind === 'fold' && block.style === 'task') ?? null;
  const think =
    task?.children.find((block): block is FoldNode => block.kind === 'fold' && block.style === 'think') ?? null;
  return { task, think };
}

/**
 * 按是否在流式、思考是否开始、是否读到文件，决定状态条阶段。
 * @param streaming 是否还在回放
 * @param steps 思考折叠里的子块
 */
export function replyPhase(streaming: boolean, steps: readonly ChatBlock[]): VfPhase {
  const started = steps.length > 0;
  const reading = steps.some((block) => block.kind === 'fold' && block.title.includes('读取文件'));
  if (streaming && !started) return 'preparing';
  if (streaming && reading) return 'executing';
  if (streaming && started) return 'thinking';
  return 'done';
}

/**
 * 顶部状态文案。
 * @param phase 当前阶段
 * @param elapsed 已用时长
 */
export function phaseHead(phase: VfPhase, elapsed: string): string {
  switch (phase) {
    case 'preparing':
      return '处理中...';
    case 'done':
      return `已完成（${elapsed}）`;
    case 'executing':
    case 'thinking':
      return `已处理（${elapsed}）`;
    default: {
      const unknown: never = phase;
      return unknown;
    }
  }
}

/**
 * 底部扫光文案。执行中显示任务，其余显示思考。
 * @param phase 当前阶段
 */
export function phaseFoot(phase: VfPhase): string {
  switch (phase) {
    case 'executing':
      return '任务执行中';
    case 'preparing':
    case 'thinking':
    case 'done':
      return '思考中...';
    default: {
      const unknown: never = phase;
      return unknown;
    }
  }
}

/**
 * 把 `[[link:文字]]` 收成源页的蓝色空链接。
 * @param text 标题或一行结果
 */
export function richText(text: string) {
  const parts = text.split(/(\[\[link:[\s\S]*?\]\])/g);
  return parts.map((part, index) => {
    const linked = /^\[\[link:([\s\S]*?)\]\]$/.exec(part);
    if (!linked) return part;
    return (
      <a
        class="vf-hlink"
        href="#"
        key={index}
        onClick={(event: MouseEvent) => {
          event.preventDefault();
        }}
      >
        {linked[1]}
      </a>
    );
  });
}
