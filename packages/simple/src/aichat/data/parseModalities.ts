/**
 * 把拼好的协议块收成渲染节点。
 * status 由归约层判断；这里只判断内容能不能形成一块。
 */
import { readJson } from './json';
import type {
  AskMoreItem,
  ButtonItem,
  ChatBlock,
  ConfirmationQuestion,
  FilePayload,
  RawPart,
  SourceItem,
  VideoItem
} from './types';

/** 归约层根据这个结果决定写入、等待或丢掉。 */
export type Materialized =
  | { type: 'block'; block: ChatBlock }
  | { type: 'process'; text: string }
  | { type: 'hidden'; text: string }
  | { type: 'wait' }
  | { type: 'drop' };

const JSON_TYPES = new Set<RawPart['type']>([
  'foldStart',
  'foldEnd',
  'recommend',
  'echarts',
  'askMore',
  'video',
  'button',
  'slices',
  'sourceSlice',
  'dataCard',
  'File',
  'UndoneFile',
  'confirmation'
]);

/**
 * 判断地址是不是 http 或 https。
 * @param url 待检查的地址
 */
export function isHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch (error) {
    console.error('[aichat] 地址无法解析', error);
    return false;
  }
}

/**
 * 数据卡片地址。站内根路径也可以。
 * @param url content.url
 */
function isCardUrl(url: string): boolean {
  if (url.startsWith('/') && !url.startsWith('//')) return true;
  return isHttpUrl(url);
}

/**
 * @param value 任意值
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * @param value 任意值
 */
function textOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/**
 * @param value 任意值
 */
function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' ? value : null;
}

/**
 * 读出一条溯源。缺标题时返回 null。
 * @param value 资料对象
 * @param redirect 同级跳转。资料自己的 redirect 优先
 */
function readSource(value: unknown, redirect: string): SourceItem | null {
  if (!isRecord(value)) return null;
  const title = textOf(value.title);
  if (!title && !textOf(value.summary)) return null;
  const ownRedirect = value.redirect;
  let nextRedirect = redirect;
  if (typeof ownRedirect === 'string') nextRedirect = ownRedirect;
  else if (ownRedirect != null) nextRedirect = JSON.stringify(ownRedirect);
  return {
    sortNo: textOf(value.sortNo),
    sourceLogo: textOf(value.sourceLogo),
    sourceName: textOf(value.sourceName),
    title,
    summary: textOf(value.summary),
    redirect: nextRedirect
  };
}

/**
 * 把拼好的一块收成渲染结果。JSON 不完整时返回 wait。
 * @param part 已经按 status 拼过 content 的协议块
 */
export function materialize(part: RawPart): Materialized {
  if (part.type === 'process') {
    return part.content ? { type: 'process', text: part.content } : { type: 'drop' };
  }
  if (part.type === 'hidden') {
    return { type: 'hidden', text: part.content };
  }
  if (part.type === 'text') {
    return { type: 'drop' };
  }
  if (JSON_TYPES.has(part.type)) {
    const parsed = readJson(part.content, part.type);
    if (parsed == null) return part.status === 3 ? { type: 'wait' } : { type: 'drop' };
    const block = blockFromJson(part, parsed);
    return block ? { type: 'block', block } : { type: 'drop' };
  }
  const block = blockFromText(part);
  if (block) return { type: 'block', block };
  return part.status === 3 ? { type: 'wait' } : { type: 'drop' };
}

/**
 * 纯文本模态。图片、链接和图标只接受 http/https。
 * @param part 协议块
 */
function blockFromText(part: RawPart): ChatBlock | null {
  switch (part.type) {
    case 'link':
      if (!isHttpUrl(part.content)) return null;
      return { kind: 'link', url: part.content, name: part.name || part.content };
    case 'image':
      if (!isHttpUrl(part.content)) return null;
      return {
        kind: 'image',
        url: part.content,
        name: part.name,
        width: part.width,
        height: part.height
      };
    case 'icon':
      if (!isHttpUrl(part.content)) return null;
      return { kind: 'icon', url: part.content, width: part.width, height: part.height };
    case 'slice':
      if (!part.content) return null;
      return { kind: 'slice', label: part.content, redirect: part.redirect };
    default:
      return null;
  }
}

/**
 * JSON 模态。解析失败的调用方已经挡在外面。
 * @param part 协议块
 * @param parsed content 解析结果
 */
function blockFromJson(part: RawPart, parsed: unknown): ChatBlock | null {
  switch (part.type) {
    case 'foldStart':
    case 'foldEnd':
      return null;
    case 'recommend':
      return recommendBlock(parsed);
    case 'echarts':
      return echartsBlock(parsed);
    case 'askMore':
      return askMoreBlock(parsed);
    case 'video':
      return videoBlock(parsed);
    case 'button':
      return buttonBlock(parsed);
    case 'slices':
      return slicesBlock(parsed);
    case 'sourceSlice':
      return sourceSliceBlock(parsed, part.redirect);
    case 'dataCard':
      return dataCardBlock(parsed);
    case 'File':
      return fileBlock(parsed);
    case 'UndoneFile':
      return undoneBlock(parsed);
    case 'confirmation':
      return confirmationBlock(parsed);
    default:
      return null;
  }
}

/**
 * @param parsed 文件对象
 */
function fileBlock(parsed: unknown): ChatBlock | null {
  if (!isRecord(parsed)) return null;
  const file = readFile(parsed);
  return file ? { kind: 'file', file } : null;
}

/**
 * @param parsed 文件字段
 */
function readFile(raw: Record<string, unknown>): FilePayload | null {
  const fileName = textOf(raw.fileName);
  const downloadUrl = textOf(raw.downloadUrl);
  if (!fileName && !downloadUrl) return null;
  return {
    fileName,
    fileKey: textOf(raw.fileKey),
    fileSize: numberOrNull(raw.fileSize),
    security: textOf(raw.security),
    downloadUrl
  };
}

/**
 * @param parsed 题目数组
 */
function confirmationBlock(parsed: unknown): ChatBlock | null {
  if (!Array.isArray(parsed)) return null;
  const questions: ConfirmationQuestion[] = [];
  for (const item of parsed) {
    if (!isRecord(item)) continue;
    const options = Array.isArray(item.options)
      ? item.options.filter((option): option is string => typeof option === 'string')
      : [];
    questions.push({
      type: textOf(item.type) || 'SINGLE',
      title: textOf(item.title),
      options
    });
  }
  if (questions.length === 0) return null;
  return { kind: 'confirmation', questions };
}

/**
 * @param parsed 字符串数组
 */
function recommendBlock(parsed: unknown): ChatBlock | null {
  if (!Array.isArray(parsed)) return null;
  const items = parsed
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0 && item.length <= 100)
    .slice(0, 3);
  if (items.length === 0) return null;
  return { kind: 'recommend', items };
}

/**
 * @param parsed `{ option }` 或 option 本身
 */
function echartsBlock(parsed: unknown): ChatBlock | null {
  if (!isRecord(parsed)) return null;
  const option = 'option' in parsed ? parsed.option : parsed;
  if (!isRecord(option)) return null;
  return { kind: 'echarts', option };
}

/**
 * @param parsed 问题数组
 */
function askMoreBlock(parsed: unknown): ChatBlock | null {
  if (!Array.isArray(parsed)) return null;
  const items: AskMoreItem[] = [];
  for (const item of parsed) {
    if (!isRecord(item)) continue;
    const question = textOf(item.question).trim();
    if (!question) continue;
    items.push({
      pluginId: numberOrNull(item.pluginId),
      question
    });
  }
  if (items.length === 0) return null;
  return { kind: 'askMore', items };
}

/**
 * @param parsed 视频数组
 */
function videoBlock(parsed: unknown): ChatBlock | null {
  if (!Array.isArray(parsed)) return null;
  const items: VideoItem[] = [];
  for (const item of parsed.slice(0, 50)) {
    if (!isRecord(item)) continue;
    const sourceUrl = textOf(item.source_url);
    if (!sourceUrl && !textOf(item.title)) continue;
    items.push({
      title: textOf(item.title),
      cover: textOf(item.cover),
      sourceUrl,
      sourceMobileUrl: textOf(item.source_mobile_url)
    });
  }
  if (items.length === 0) return null;
  return { kind: 'video', items };
}

/**
 * @param parsed 按钮数组
 */
function buttonBlock(parsed: unknown): ChatBlock | null {
  if (!Array.isArray(parsed)) return null;
  const items: ButtonItem[] = [];
  for (const item of parsed) {
    if (!isRecord(item)) continue;
    const name = textOf(item.name);
    if (!name && !textOf(item.icon)) continue;
    const redirect = item.redirect;
    items.push({
      icon: textOf(item.icon),
      floating: item.isLevitation === true,
      name,
      tips: textOf(item.tips),
      redirect: typeof redirect === 'string' ? redirect : redirect == null ? '' : JSON.stringify(redirect)
    });
  }
  if (items.length === 0) return null;
  return { kind: 'button', items };
}

/**
 * @param parsed 溯源集合
 */
function slicesBlock(parsed: unknown): ChatBlock | null {
  if (!isRecord(parsed)) return null;
  const rawResults = parsed.results;
  const results =
    typeof rawResults === 'string' ? readJson(rawResults, 'slices.results') : rawResults;
  if (!Array.isArray(results)) return null;
  const items = results
    .map((item) => readSource(item, ''))
    .filter((item): item is SourceItem => item != null);
  if (items.length === 0) return null;
  return {
    kind: 'slices',
    title: textOf(parsed.title) || `${items.length}篇资料`,
    alertTitle: textOf(parsed.alertTitle) || textOf(parsed.title),
    items
  };
}

/**
 * @param parsed 单条溯源
 * @param redirect 同级跳转
 */
function sourceSliceBlock(parsed: unknown, redirect: string): ChatBlock | null {
  const item = readSource(parsed, redirect);
  if (!item) return null;
  return { kind: 'sourceSlice', item, redirect: item.redirect || redirect };
}

/**
 * @param parsed `{ url, data }`
 */
function dataCardBlock(parsed: unknown): ChatBlock | null {
  if (!isRecord(parsed)) return null;
  const url = textOf(parsed.url).trim();
  if (!isCardUrl(url)) return null;
  return { kind: 'dataCard', url, data: 'data' in parsed ? parsed.data : {} };
}

/**
 * @param parsed 未完成文件
 */
function undoneBlock(parsed: unknown): ChatBlock | null {
  if (!isRecord(parsed)) return null;
  const fileName = textOf(parsed.fileName);
  if (!fileName) return null;
  const remark = isRecord(parsed.remark) ? parsed.remark : {};
  const taskId = textOf(parsed.taskId) || textOf(parsed.taskID);
  return {
    kind: 'undoneFile',
    fileName,
    security: textOf(parsed.security),
    taskId,
    progress: numberOrNull(remark.percent) ?? numberOrNull(remark.progress),
    pollUrl: textOf(remark.pollUrl) || textOf(remark.url),
    createdAt: null
  };
}
