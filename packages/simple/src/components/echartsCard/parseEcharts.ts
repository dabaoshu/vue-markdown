import type { EChartsOption } from 'echarts';

/**
 * 多模态 Chat 里 echarts 解析后的结果。
 *
 * `content` 按接口约定是 JSON 字符串，解析后形如 `{ option: EChartsOption }`。
 * 流式场景只拼接各包的 `content`，`status` 取最后一包：
 * - 0：完整包，可以渲染
 * - 1：拆包结束，可以渲染
 * - 2：传输中，不展示
 * - 3：传输中，JSON 已经能解析时展示，否则继续等待
 */
export interface ParsedEcharts {
  /** 可交给 echarts.setOption 的配置。还不能画时为 null */
  option: EChartsOption | null;
  /** 拼接后的 content 原文。对象入参会序列化成字符串 */
  content: string;
  /** 协议 status。没有该字段时按 0 处理 */
  status: number;
  /** status 为 2 时为 false，图表不展示 */
  visible: boolean;
  /** 终态下的失败原因。传输中的半包不算失败 */
  error: string | null;
}

/** 协议里会单独出现的传输状态 */
export type EchartsTransferStatus = 0 | 1 | 2 | 3;

const OPTION_KEYS = [
  'series',
  'xAxis',
  'yAxis',
  'dataset',
  'radar',
  'geo',
  'parallel',
  'visualMap',
  'timeline',
  'calendar'
] as const;

/**
 * 把多模态 Chat 的 echarts 数据解析成图表配置。
 *
 * 支持这些入参：
 * - `{ type: 'echarts', content }`，content 是 `{"option":...}` 字符串或对象
 * - 单个流式包 `{ status, result }`，result 是上面对象的 JSON 字符串
 * - 流式包数组，按顺序拼接 content
 * - 多行 `data: {...}` 的 SSE 文本
 * - 非流式响应 `{ bo: { result } }`，result 为模态数组的 JSON 字符串
 * - 已经解析好的 `{ option }` 或 ECharts option
 *
 * @param source 接口原文或已经 JSON.parse 过的对象
 * @returns 解析结果。失败时 `error` 有值，不抛异常
 */
export function parseEchartsSource(source: unknown): ParsedEcharts {
  try {
    return parseUnknown(source);
  } catch (error) {
    return fail(toErrorMessage(error), '', 0);
  }
}

/**
 * 按入参形态分流。字符串会先尝试按 SSE 或 JSON 解开。
 *
 * @param source 当前这一层的值
 * @returns 解析结果
 */
function parseUnknown(source: unknown): ParsedEcharts {
  if (source == null || source === '') {
    return fail('没有图表数据');
  }

  if (typeof source === 'string') {
    return parseString(source);
  }

  if (Array.isArray(source)) {
    return parseArray(source);
  }

  if (isRecord(source)) {
    return parseRecord(source);
  }

  return fail('无法识别的 echarts 数据');
}

/**
 * 解析字符串。SSE 文本走分包拼接，其余按 JSON 再进入对象解析。
 *
 * @param input 原始字符串
 * @returns 解析结果
 */
function parseString(input: string): ParsedEcharts {
  const text = input.replace(/^\uFEFF/, '').trim();
  if (!text) {
    return fail('没有图表数据');
  }

  if (text.includes('data:')) {
    const sse = parseSse(text);
    if (sse) {
      return sse;
    }
  }

  try {
    return parseUnknown(JSON.parse(text) as unknown);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return fail(`echarts JSON 无法解析：${error.message}`);
    }
    throw error;
  }
}

/**
 * 把 SSE 正文拆成流式包。不是 SSE 时返回 null，交给 JSON 解析。
 *
 * @param text 可能包含多行 `data:` 的文本
 * @returns 解析结果；文本里没有 data 事件时返回 null
 */
function parseSse(text: string): ParsedEcharts | null {
  const packets: unknown[] = [];
  const lines = text.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) {
      continue;
    }
    const payload = trimmed.slice(5).trim();
    if (!payload || payload === '[DONE]') {
      continue;
    }
    try {
      packets.push(JSON.parse(payload) as unknown);
    } catch (error) {
      return fail(`流式数据无法解析：${toErrorMessage(error)}`);
    }
  }

  if (packets.length === 0) {
    return null;
  }

  return parseArray(packets);
}

/**
 * 数组要么是同一张图的流式包，要么是一条消息里的多个模态块。
 *
 * @param items 流式包或模态块
 * @returns 解析结果。多个 echarts 块时使用第一张
 */
function parseArray(items: unknown[]): ParsedEcharts {
  if (items.length === 0) {
    return fail('没有可解析的 echarts 数据');
  }

  if (items.every(item => isEnvelope(item))) {
    return assemble(items);
  }

  const block = items.find(item => isRecord(item) && item.type === 'echarts');
  if (!block || !isRecord(block)) {
    return fail('没有 type 为 echarts 的数据');
  }

  return finishBlock(block, 0);
}

/**
 * 识别对象是流式包、非流式响应、模态块，还是现成的 option。
 *
 * @param record 已解析对象
 * @returns 解析结果
 */
function parseRecord(record: Record<string, unknown>): ParsedEcharts {
  if (isRecord(record.bo) && 'result' in record.bo) {
    return parseUnknown(record.bo.result);
  }

  if (isEnvelope(record)) {
    return assemble([record]);
  }

  if (typeof record.type === 'string' && record.type !== 'echarts') {
    return fail('当前类型不是 echarts');
  }

  if (
    'type' in record ||
    'content' in record ||
    'option' in record ||
    looksLikeOption(record)
  ) {
    return finishBlock(record, 0);
  }

  return fail('无法识别的 echarts 数据');
}

/**
 * 按顺序拼接同一张 echarts 的 content，status 以最后一包为准。
 * 其它 type 的包会跳过。后续包可以不带 type。
 *
 * @param packets 流式包列表
 * @returns 解析结果
 */
function assemble(packets: unknown[]): ParsedEcharts {
  const parts: Array<string | Record<string, unknown>> = [];
  let status = 0;
  let sawEcharts = false;
  let sawOtherType = false;

  for (const packet of packets) {
    if (!isRecord(packet) || !('result' in packet)) {
      continue;
    }

    const block = readBlock(packet.result);
    if (block.type && block.type !== 'echarts') {
      sawOtherType = true;
      continue;
    }

    if (block.type === 'echarts') {
      sawEcharts = true;
    }

    if (typeof block.content === 'string') {
      if (block.content) {
        parts.push(block.content);
      }
    } else if (block.content) {
      parts.push(block.content);
    }

    if (typeof packet.status === 'number') {
      status = packet.status;
    }
  }

  if (!sawEcharts && sawOtherType && parts.length === 0) {
    return fail('当前类型不是 echarts', '', status);
  }

  return finishParts(parts, status);
}

/**
 * 把单个模态块收成图表配置。没有 content 时，把对象本身当作 `{ option }` 或 option。
 *
 * @param record 模态块或 option 对象
 * @param status 传输状态
 * @returns 解析结果
 */
function finishBlock(record: Record<string, unknown>, status: number): ParsedEcharts {
  if (typeof record.type === 'string' && record.type !== 'echarts') {
    return fail('当前类型不是 echarts', '', status);
  }

  if ('content' in record) {
    const content = normalizeContent(record.content);
    if (content == null) {
      return fail('echarts content 不是字符串或对象', '', status);
    }
    return finishParts(content === '' ? [] : [content], status);
  }

  return finishParts([record], status);
}

/**
 * status 为 2 时只保留原文、不渲染。status 为 3 时 JSON 不完整不算失败。
 *
 * @param parts 按到达顺序排好的 content 片段
 * @param status 最后一包的 status
 * @returns 解析结果
 */
function finishParts(
  parts: Array<string | Record<string, unknown>>,
  status: number
): ParsedEcharts {
  const joined = joinParts(parts);
  const serialized = typeof joined === 'string' ? joined : JSON.stringify(joined ?? '');

  if (status === 2) {
    return pending(serialized, status, false);
  }

  try {
    if (joined == null || joined === '') {
      throw new Error('echarts content 为空');
    }
    const option = contentToOption(joined);
    return {
      option,
      content: serialized,
      status,
      visible: true,
      error: null
    };
  } catch (error) {
    if (status === 3) {
      return pending(serialized, status, true);
    }
    const message =
      error instanceof SyntaxError
        ? `echarts content 无法解析：${error.message}`
        : toErrorMessage(error);
    return fail(message, serialized, status);
  }
}

/**
 * 从 content 中取出 ECharts option。
 * 协议形态是 `{ option }`；已经是 option 对象时直接使用。
 *
 * @param content 拼接后的 content
 * @returns ECharts 配置
 */
function contentToOption(content: string | Record<string, unknown>): EChartsOption {
  let value: unknown = content;

  if (typeof value === 'string') {
    value = JSON.parse(value) as unknown;
    if (typeof value === 'string') {
      value = JSON.parse(value) as unknown;
    }
  }

  if (!isRecord(value)) {
    throw new Error('echarts content 不是对象');
  }

  if ('option' in value) {
    let option: unknown = value.option;
    if (typeof option === 'string') {
      option = JSON.parse(option) as unknown;
    }
    if (!isRecord(option)) {
      throw new Error('echarts option 不是对象');
    }
    return option as EChartsOption;
  }

  if (looksLikeOption(value)) {
    return value as EChartsOption;
  }

  throw new Error('echarts content 缺少 option');
}

/**
 * 读取一包里的 result。result 本身必须是模态对象的 JSON，content 才是被拆开的片段。
 *
 * @param result 流式包的 result 字段
 * @returns 模态类型和这一包的 content
 */
function readBlock(result: unknown): {
  type?: string;
  content: string | Record<string, unknown> | null;
} {
  let value = result;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return { content: '' };
    }
    try {
      value = JSON.parse(trimmed) as unknown;
    } catch (error) {
      throw new Error(`result 不是合法的 JSON：${toErrorMessage(error)}`);
    }
  }

  if (typeof value === 'string') {
    return { content: value };
  }

  if (!isRecord(value)) {
    return { content: null };
  }

  if ('type' in value || 'content' in value) {
    return {
      type: typeof value.type === 'string' ? value.type : undefined,
      content: normalizeContent(value.content)
    };
  }

  if ('option' in value || looksLikeOption(value)) {
    return { type: 'echarts', content: value };
  }

  return { content: null };
}

/**
 * 流式包带 result，并且带有 status、chatUuid 或 finishReason。
 *
 * @param value 待判断的值
 * @returns 是否为流式包
 */
function isEnvelope(value: unknown): boolean {
  if (!isRecord(value) || !('result' in value) || looksLikeOption(value)) {
    return false;
  }

  return 'status' in value || 'chatUuid' in value || 'finishReason' in value;
}

/**
 * 判断对象是否已经是 ECharts option，而不是协议包装。
 *
 * @param value 对象
 * @returns 含有任一图表字段时为 true
 */
function looksLikeOption(value: Record<string, unknown>): boolean {
  return OPTION_KEYS.some(key => key in value);
}

/**
 * content 只接受字符串或对象。字符串用于分包拼接，对象表示已经解析过。
 *
 * @param content 模态块上的 content
 * @returns 规范化后的 content；类型不对时返回 null
 */
function normalizeContent(content: unknown): string | Record<string, unknown> | null {
  if (typeof content === 'string' || isRecord(content)) {
    return content;
  }
  if (content == null) {
    return '';
  }
  return null;
}

/**
 * 字符串片段直接拼接。出现对象时说明这一包已经是完整配置，取最后一项。
 *
 * @param parts content 片段
 * @returns 拼接结果
 */
function joinParts(
  parts: Array<string | Record<string, unknown>>
): string | Record<string, unknown> | null {
  if (parts.length === 0) {
    return '';
  }

  if (parts.every((part): part is string => typeof part === 'string')) {
    return parts.join('');
  }

  return parts[parts.length - 1] ?? null;
}

/**
 * @param value 任意值
 * @returns 是否为普通对象
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * @param message 失败原因
 * @param content 已经拿到的 content
 * @param status 传输状态
 * @returns 失败结果
 */
function fail(message: string, content = '', status = 0): ParsedEcharts {
  return {
    option: null,
    content,
    status,
    visible: status !== 2,
    error: message
  };
}

/**
 * @param content 已经拿到的 content
 * @param status 传输状态
 * @param visible 是否允许展示占位
 * @returns 尚未形成图表的结果
 */
function pending(content: string, status: number, visible: boolean): ParsedEcharts {
  return {
    option: null,
    content,
    status,
    visible,
    error: null
  };
}

/**
 * @param error 捕获到的异常
 * @returns 给界面展示的短句
 */
function toErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'echarts 解析失败';
}
