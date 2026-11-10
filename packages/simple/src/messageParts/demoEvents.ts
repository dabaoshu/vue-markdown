import type { MessageDraft, MessageEvent, Part } from '@nnnb/markdown';

/** 演示数据集 */
export type DemoDatasetId = 'short' | 'large' | 'long' | 'error';

/** 长任务工具参数的目标长度，约 1.2MB 的 ASCII 文本 */
const LONG_TASK_CHARS = 1_200_000;

/** 长任务每次写入的块大小 */
const LONG_TASK_CHUNK = 16_384;

/** 一套可播放的事件，以及里面正文字符的大概体量 */
export interface DemoDataset {
  id: DemoDatasetId;
  label: string;
  events: MessageEvent[];
  /** append / input / 过程文案的字符数 */
  chars: number;
}

const SHORT_EVENTS: MessageEvent[] = [
  { type: 'process.open', id: 'task-1', text: '任务执行中' },
  { type: 'process.open', id: 'think-1', text: '思考中' },
  { type: 'markdown.append', text: '先核对工单范围。' },
  { type: 'process.close', id: 'think-1', text: '已深度思考' },
  { type: 'process.set', text: '正在查看工单' },
  { type: 'process.set', text: '正在读取附件' },
  { type: 'markdown.append', text: '我先核对工单，再给你结论。' },
  { type: 'tool.open', id: 'call-bill', name: 'queryBill' },
  { type: 'tool.phase', id: 'call-bill', phase: 'running' },
  { type: 'tool.input', id: 'call-bill', text: '{"billId":"INC-0142"' },
  { type: 'tool.input', id: 'call-bill', text: '}' },
  {
    type: 'markdown.append',
    text: '查到工单 **INC-0142**，状态是处理中。'
  },
  { type: 'tool.phase', id: 'call-bill', phase: 'succeeded' },
  { type: 'tool.close', id: 'call-bill' },
  { type: 'process.remove' },
  { type: 'process.close', id: 'task-1', text: '已完成' },
  {
    type: 'markdown.append',
    text: '\n\n可以继续补充手机号后四位，我帮你对一下联系人。'
  },
  { type: 'block.open', id: 'card-bill', blockType: 'summary' },
  {
    type: 'block.data',
    id: 'card-bill',
    data: { title: '工单摘要', billId: 'INC-0142', status: '处理中' }
  },
  { type: 'block.close', id: 'card-bill' },
  { type: 'turn.close' }
];

/**
 * 故意混进失败事件，并在结尾留下未关闭的工具和容器。
 * 空追加、没有过程时的 remove 会被忽略，不进 issues。
 */
const ERROR_EVENTS: MessageEvent[] = [
  {
    type: 'markdown.append',
    text: '先写一段正常正文。后面有几条会被拒绝，树保持拒绝前的样子。\n\n'
  },
  { type: 'markdown.append', text: '' },
  { type: 'process.remove' },
  { type: 'process.settle' },
  { type: 'tool.open', id: 'call-bill', name: 'queryBill' },
  { type: 'tool.input', id: 'call-bill', text: '{"billId":"INC-0142"}' },
  {
    type: 'markdown.append',
    text: '工具还开着，这段写在工具里面。'
  },
  { type: 'tool.open', id: 'call-bill', name: 'queryBillAgain' },
  { type: 'tool.open', id: '', name: 'empty' },
  { type: 'tool.input', id: 'missing-tool', text: '{}' },
  { type: 'tool.phase', id: 'missing-tool', phase: 'failed', error: '不存在' },
  { type: 'tool.close', id: 'missing-tool' },
  { type: 'block.data', id: 'missing-card', data: { title: '没有这张卡' } },
  { type: 'block.close', id: 'missing-card' },
  {
    type: 'block.open',
    id: 'batch-1',
    blockType: 'batch',
    container: true
  },
  {
    type: 'markdown.append',
    text: '批次也没关。写入点停在工具和批次两层上。'
  }
];

const BATCH_COUNT = 3;
const TOOLS_PER_BATCH = 12;
const LOG_LINES = 18;
const REPORT_ROWS = 36;

/**
 * 三套演示数据。1.2m 长任务在第一次点开时才生成。
 */
export const DEMO_DATASETS: DemoDataset[] = [
  {
    id: 'short',
    label: '短对话',
    events: SHORT_EVENTS,
    chars: countChars(SHORT_EVENTS)
  },
  {
    id: 'large',
    label: '大数据',
    events: buildLargeEvents(),
    chars: 0
  },
  {
    id: 'long',
    label: '长任务',
    events: [],
    chars: LONG_TASK_CHARS
  },
  {
    id: 'error',
    label: '错误序列',
    events: ERROR_EVENTS,
    chars: countChars(ERROR_EVENTS)
  }
];

DEMO_DATASETS[1].chars = countChars(DEMO_DATASETS[1].events);

/**
 * 按 id 取数据集。长任务首次访问时生成 1.2m 参数。
 *
 * @param id 短对话、大数据或长任务
 * @returns 对应数据集
 */
export function getDataset(id: DemoDatasetId): DemoDataset {
  switch (id) {
    case 'short':
      return DEMO_DATASETS[0];
    case 'large':
      return DEMO_DATASETS[1];
    case 'long':
      return ensureLongTask();
    case 'error':
      return DEMO_DATASETS[3];
    default: {
      const unexpected: never = id;
      console.error('[message-parts demo] 未知数据集', unexpected);
      return DEMO_DATASETS[0];
    }
  }
}

/**
 * 生成并缓存长任务。参数本体只保留一份，事件里是它的切片。
 *
 * @returns 长任务数据集
 */
function ensureLongTask(): DemoDataset {
  const slot = DEMO_DATASETS[2];
  if (slot.events.length > 0) {
    return slot;
  }
  slot.events = buildLongTaskEvents();
  slot.chars = countChars(slot.events);
  return slot;
}

/**
 * 给事件列表用的短标签。
 *
 * @param event 一条演示事件
 * @returns 单行说明
 */
export function eventLabel(event: MessageEvent): string {
  switch (event.type) {
    case 'markdown.append':
      return `markdown.append  ${preview(event.text)}`;
    case 'markdown.break':
      return 'markdown.break';
    case 'process.set':
      return `process.set  ${event.text}`;
    case 'process.open':
      return `process.open  ${event.text}`;
    case 'process.settle':
      return 'process.settle';
    case 'process.remove':
      return 'process.remove';
    case 'process.close':
      return event.text
        ? `process.close  ${event.text}`
        : `process.close  ${event.id}`;
    case 'tool.open':
      return `tool.open  ${event.name}`;
    case 'tool.input':
      return `tool.input  ${preview(event.text)}`;
    case 'tool.phase':
      return `tool.phase  ${event.phase}`;
    case 'tool.close':
      return `tool.close  ${event.id}`;
    case 'block.open':
      return `block.open  ${event.blockType}`;
    case 'block.data':
      return 'block.data';
    case 'block.close':
      return `block.close  ${event.id}`;
    case 'turn.close':
      return 'turn.close';
    default: {
      const unexpected: never = event;
      console.error('[message-parts demo] 未知事件', unexpected);
      return 'unknown';
    }
  }
}

/** 草稿规模，给页面上的统计行用 */
export interface DraftStats {
  nodes: number;
  tools: number;
  blocks: number;
  markdownChars: number;
  toolInputChars: number;
}

/**
 * 统计整棵树的节点和字符。
 *
 * @param draft 当前草稿
 * @returns 规模
 */
export function draftStats(draft: MessageDraft): DraftStats {
  const stats: DraftStats = {
    nodes: 0,
    tools: 0,
    blocks: 0,
    markdownChars: 0,
    toolInputChars: 0
  };
  walkParts(draft.parts, (part) => {
    stats.nodes += 1;
    switch (part.kind) {
      case 'markdown':
        stats.markdownChars += part.text.length;
        break;
      case 'tool':
        stats.tools += 1;
        stats.toolInputChars += part.input.length;
        break;
      case 'block':
        stats.blocks += 1;
        break;
      case 'process':
        break;
      default: {
        const unexpected: never = part;
        console.error('[message-parts demo] 未知片段', unexpected);
      }
    }
  });
  return stats;
}

/**
 * 右边草稿栏用的结构大纲，不展开工具参数和长正文。
 *
 * @param draft 当前草稿
 * @returns 多行文本
 */
export function draftOutline(draft: MessageDraft): string {
  const lines: string[] = [];
  writeOutline(draft.parts, 0, lines);
  return lines.join('\n');
}

/**
 * 一次导出任务。参数按块追加到同一个工具上，总长 1.2m。
 *
 * @returns 长任务事件
 */
function buildLongTaskEvents(): MessageEvent[] {
  const payload = buildLongPayload();
  const events: MessageEvent[] = [
    { type: 'process.set', text: '开始导出全量日志' },
    {
      type: 'markdown.append',
      text: '这是一次长任务。大约 1.2m 的日志会分块写进同一个工具，正文只保留开始和结束。\n\n'
    },
    { type: 'tool.open', id: 'call-full-log', name: 'exportFullLog' },
    { type: 'tool.phase', id: 'call-full-log', phase: 'running' }
  ];

  const marks = [400_000, 800_000, payload.length];
  let markAt = 0;
  for (let index = 0; index < payload.length; index += LONG_TASK_CHUNK) {
    const next = Math.min(index + LONG_TASK_CHUNK, payload.length);
    events.push({
      type: 'tool.input',
      id: 'call-full-log',
      text: payload.slice(index, next)
    });
    while (markAt < marks.length && next >= marks[markAt]) {
      events.push({
        type: 'process.set',
        text: `已写入 ${formatMillion(marks[markAt])} / ${formatMillion(payload.length)}`
      });
      markAt += 1;
    }
  }

  events.push({ type: 'process.remove' });
  events.push({
    type: 'markdown.append',
    text: `导出完成，参数 ${formatMillion(payload.length)}。\n`
  });
  events.push({ type: 'tool.phase', id: 'call-full-log', phase: 'succeeded' });
  events.push({ type: 'tool.close', id: 'call-full-log' });
  events.push({ type: 'process.remove' });
  events.push({ type: 'block.open', id: 'card-full-log', blockType: 'summary' });
  events.push({
    type: 'block.data',
    id: 'card-full-log',
    data: {
      title: '全量日志',
      billId: 'exportFullLog',
      status: formatMillion(payload.length)
    }
  });
  events.push({ type: 'block.close', id: 'card-full-log' });
  events.push({ type: 'turn.close' });
  return events;
}

/**
 * 造一段刚好 1.2m 的日志。用 repeat 一次摊开，避免逐行拼接。
 *
 * @returns 长度为 LONG_TASK_CHARS 的文本
 */
function buildLongPayload(): string {
  const line =
    'INC-2048 batch=2 level=INFO latency=36ms path=/api/fault/export/segment checked\n';
  const times = Math.ceil(LONG_TASK_CHARS / line.length);
  return line.repeat(times).slice(0, LONG_TASK_CHARS);
}

/**
 * 把字符数写成 m 单位，给过程文案用。
 *
 * @param value 字符数
 * @returns 如 1.20m
 */
function formatMillion(value: number): string {
  return `${(value / 1_000_000).toFixed(2)}m`;
}

/**
 * 生成三批工单查询，外加一份长报告和一次大参数导出。
 *
 * @returns 大数据事件
 */
function buildLargeEvents(): MessageEvent[] {
  const events: MessageEvent[] = [
    { type: 'process.set', text: '正在汇总近 24 小时告警' },
    {
      type: 'markdown.append',
      text: '这次按三批工单核对。每批里面是多次工具调用，最后给一张汇总表。\n\n'
    }
  ];

  for (let batch = 0; batch < BATCH_COUNT; batch += 1) {
    const batchId = `batch-${batch + 1}`;
    events.push({
      type: 'block.open',
      id: batchId,
      blockType: 'batch',
      container: true
    });
    events.push({
      type: 'markdown.append',
      text: `### 批次 ${batch + 1}\n\n共 ${TOOLS_PER_BATCH} 张工单。\n\n`
    });
    events.push({
      type: 'process.set',
      text: `正在核对批次 ${batch + 1}`
    });

    for (let index = 0; index < TOOLS_PER_BATCH; index += 1) {
      const serial = batch * TOOLS_PER_BATCH + index;
      const bill = `INC-${String(2000 + serial).padStart(4, '0')}`;
      const toolId = `call-${bill}`;
      const failed = serial % 11 === 10;
      events.push({ type: 'process.set', text: `正在查询 ${bill}` });
      events.push({
        type: 'tool.open',
        id: toolId,
        name: failed ? 'searchLogs' : 'queryBill'
      });
      events.push({ type: 'tool.phase', id: toolId, phase: 'running' });
      pushChunks(events, toolId, buildToolInput(bill, serial));
      if (failed) {
        events.push({
          type: 'tool.phase',
          id: toolId,
          phase: 'failed',
          error: `${bill} 查询超时，已保留原始日志。`
        });
      } else {
        events.push({
          type: 'markdown.append',
          text: `**${bill}** 已核对，耗时 ${18 + (serial % 40)} ms。\n`
        });
        events.push({ type: 'tool.phase', id: toolId, phase: 'succeeded' });
      }
      events.push({ type: 'tool.close', id: toolId });
    }

    events.push({ type: 'process.remove' });
    events.push({ type: 'block.close', id: batchId });
  }

  events.push({ type: 'process.remove' });
  events.push({ type: 'tool.open', id: 'call-export', name: 'exportReport' });
  events.push({ type: 'tool.phase', id: 'call-export', phase: 'running' });
  pushChunks(events, 'call-export', buildExportInput());
  events.push({
    type: 'markdown.append',
    text: '导出参数已收下，下面是给人看的汇总。\n'
  });
  events.push({ type: 'tool.phase', id: 'call-export', phase: 'succeeded' });
  events.push({ type: 'tool.close', id: 'call-export' });
  pushChunksText(events, buildReport());
  events.push({
    type: 'block.open',
    id: 'card-total',
    blockType: 'summary'
  });
  events.push({
    type: 'block.data',
    id: 'card-total',
    data: {
      title: '三批合计',
      billId: `${BATCH_COUNT * TOOLS_PER_BATCH} 张`,
      status: '已核对'
    }
  });
  events.push({ type: 'block.close', id: 'card-total' });
  events.push({ type: 'turn.close' });
  return events;
}

/**
 * 把大段工具参数拆成多次 input，模拟流式参数。
 *
 * @param events 目标序列
 * @param id 工具 id
 * @param text 完整参数
 */
function pushChunks(events: MessageEvent[], id: string, text: string): void {
  const size = 420;
  for (let index = 0; index < text.length; index += size) {
    events.push({
      type: 'tool.input',
      id,
      text: text.slice(index, index + size)
    });
  }
}

/**
 * 把长正文拆成多次 append。打开的 markdown 会把它们合成一段。
 *
 * @param events 目标序列
 * @param text 完整正文
 */
function pushChunksText(events: MessageEvent[], text: string): void {
  const size = 240;
  for (let index = 0; index < text.length; index += size) {
    events.push({
      type: 'markdown.append',
      text: text.slice(index, index + size)
    });
  }
}

/**
 * 一张工单的查询参数，里面带多行日志。
 *
 * @param bill 工单号
 * @param serial 序号，用来让每张工单的日志不一样
 * @returns JSON 文本
 */
function buildToolInput(bill: string, serial: number): string {
  const logs: string[] = [];
  for (let line = 0; line < LOG_LINES; line += 1) {
    const level = line % 5 === 0 ? 'ERROR' : 'INFO';
    logs.push(
      `${bill} #${String(line).padStart(2, '0')} ${level} latency=${18 + ((serial + line) % 80)}ms path=/api/fault/${bill}/segment/${line}`
    );
  }
  return JSON.stringify({
    billId: bill,
    window: '24h',
    serial,
    logs
  });
}

/**
 * 单独放一个更大的导出参数，用来压渲染和草稿体积。
 *
 * @returns JSON 文本
 */
function buildExportInput(): string {
  const rows: string[] = [];
  for (let index = 0; index < 240; index += 1) {
    const bill = `INC-${String(2000 + (index % (BATCH_COUNT * TOOLS_PER_BATCH))).padStart(4, '0')}`;
    rows.push(
      `${bill},batch=${(index % BATCH_COUNT) + 1},retry=${index % 4},note=segment-${index}-checked`
    );
  }
  return JSON.stringify({
    format: 'csv',
    rows
  });
}

/**
 * 结尾的长 Markdown：说明、表格和一段日志代码块。
 *
 * @returns Markdown 源码
 */
function buildReport(): string {
  const lines = [
    '\n\n## 汇总\n\n三批工单都已经跑完。失败的调用停在搜索日志，成功的调用留在各自的批次里。\n\n',
    '| 工单 | 批次 | 耗时 | 结果 |\n| --- | --- | --- | --- |\n'
  ];
  const total = BATCH_COUNT * TOOLS_PER_BATCH;
  for (let serial = 0; serial < REPORT_ROWS; serial += 1) {
    const bill = `INC-${String(2000 + (serial % total)).padStart(4, '0')}`;
    const batch = (serial % BATCH_COUNT) + 1;
    const failed = serial % 11 === 10;
    lines.push(
      `| ${bill} | ${batch} | ${18 + (serial % 40)} ms | ${failed ? '超时' : '已核对'} |\n`
    );
  }
  lines.push('\n```text\n');
  for (let index = 0; index < 80; index += 1) {
    lines.push(
      `report line ${String(index).padStart(3, '0')} source=batch-${(index % BATCH_COUNT) + 1} ok=${index % 11 !== 10}\n`
    );
  }
  lines.push('```\n');
  return lines.join('');
}

/**
 * 统计事件里会进入树的字符。
 *
 * @param events 事件列表
 * @returns 字符数
 */
function countChars(events: readonly MessageEvent[]): number {
  let total = 0;
  for (const event of events) {
    switch (event.type) {
      case 'markdown.append':
      case 'tool.input':
      case 'process.set':
      case 'process.open':
        total += event.text.length;
        break;
      case 'process.close':
        total += event.text?.length ?? 0;
        break;
      case 'tool.phase':
        total += event.error?.length ?? 0;
        break;
      case 'markdown.break':
      case 'process.settle':
      case 'process.remove':
      case 'tool.open':
      case 'tool.close':
      case 'block.open':
      case 'block.data':
      case 'block.close':
      case 'turn.close':
        break;
      default: {
        const unexpected: never = event;
        console.error('[message-parts demo] 未知事件', unexpected);
      }
    }
  }
  return total;
}

/**
 * 深度优先访问片段。
 *
 * @param parts 当前层
 * @param visit 访问回调
 */
function walkParts(parts: readonly Part[], visit: (part: Part) => void): void {
  for (const part of parts) {
    visit(part);
    switch (part.kind) {
      case 'tool':
      case 'block':
        walkParts(part.children, visit);
        break;
      case 'markdown':
        break;
      case 'process':
        walkParts(part.children, visit);
        break;
      default: {
        const unexpected: never = part;
        console.error('[message-parts demo] 未知片段', unexpected);
      }
    }
  }
}

/**
 * 写一层大纲。
 *
 * @param parts 当前层
 * @param depth 缩进深度
 * @param lines 输出
 */
function writeOutline(parts: readonly Part[], depth: number, lines: string[]): void {
  const pad = '  '.repeat(depth);
  for (const part of parts) {
    switch (part.kind) {
      case 'markdown':
        lines.push(`${pad}markdown ${part.id} ${part.phase} ${part.text.length}字`);
        break;
      case 'process':
        lines.push(`${pad}process ${part.phase} ${part.text}`);
        writeOutline(part.children, depth + 1, lines);
        break;
      case 'tool':
        lines.push(
          `${pad}tool ${part.name} ${part.phase} 参数${part.input.length}字`
        );
        writeOutline(part.children, depth + 1, lines);
        break;
      case 'block':
        lines.push(`${pad}block ${part.type} ${part.phase}`);
        writeOutline(part.children, depth + 1, lines);
        break;
      default: {
        const unexpected: never = part;
        console.error('[message-parts demo] 未知片段', unexpected);
      }
    }
  }
}

/**
 * 把正文压成一行，避免事件列表被换行撑开。
 *
 * @param text 原文
 * @returns 最多 28 字的预览
 */
function preview(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= 28) {
    return flat;
  }
  return `${flat.slice(0, 28)}…`;
}
