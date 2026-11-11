/**
 * 流式 `multiResult` 与历史 `multiAnswer` 共用的块协议。
 * 折叠样式以 foldStart 为准；foldEnd 经常把 foldStyle 留空。
 */
import type { StreamTree } from './parseStream';

/** 协议里的原始块类型。未知类型在解析阶段丢掉。 */
export type RawPartType =
  | 'process'
  | 'foldStart'
  | 'foldEnd'
  | 'text'
  | 'link'
  | 'image'
  | 'recommend'
  | 'echarts'
  | 'askMore'
  | 'icon'
  | 'video'
  | 'hidden'
  | 'slice'
  | 'button'
  | 'slices'
  | 'sourceSlice'
  | 'dataCard'
  | 'File'
  | 'UndoneFile'
  | 'confirmation';

/**
 * 一条尚未组树的协议块。
 * JSON 类 content 先保持字符串，归约时再解析。
 * name、宽高和 redirect 是 content 的同级字段。
 */
export type RawPart = {
  type: RawPartType;
  content: string;
  status: number;
  name: string;
  width: number | null;
  height: number | null;
  redirect: string;
};

/** 折叠外观。`button` 映射为 tool，空样式映射为 task。 */
export type FoldStyle = 'task' | 'think' | 'tool';

/** 折叠标题上的元数据。`title` 来自协议字段 `content`。 */
export type FoldMeta = {
  iconUrl: string;
  foldStyle: FoldStyle;
  title: string;
  expanded: boolean;
};

/** 二次确认的一道题。样例为 SINGLE。 */
export type ConfirmationQuestion = {
  type: string;
  title: string;
  options: string[];
};

/** 文件卡片。 */
export type FilePayload = {
  fileName: string;
  fileKey: string;
  fileSize: number | null;
  security: string;
  downloadUrl: string;
};

/** 二次确认提交结果。 */
export type ConfirmAnswer = {
  title: string;
  type: string;
  values: string[];
};

/** 一次确认提交，带上来源消息 id。 */
export type ConfirmPayload = {
  messageId: string;
  answers: ConfirmAnswer[];
};

/** 渲染用文本块。连续 text 会并成一块。 */
export type TextNode = {
  kind: 'text';
  content: string;
};

/**
 * 渲染用折叠块。children 可以继续嵌套折叠。
 * `closed` 表示这一层阶段是否已经收到配对的 foldEnd，和展开收起无关。
 */
export type FoldNode = {
  kind: 'fold';
  style: FoldStyle;
  title: string;
  iconUrl: string;
  expanded: boolean;
  children: ChatBlock[];
  /** 收到 foldEnd 后为 true。流还停在这一层时为 false。 */
  closed: boolean;
};

/** 渲染用文件卡片。 */
export type FileNode = {
  kind: 'file';
  file: FilePayload;
};

/** 渲染用推荐问。最多 3 条，单条最多 100 字。 */
export type RecommendNode = {
  kind: 'recommend';
  items: string[];
};

/** 渲染用超链接。 */
export type LinkNode = {
  kind: 'link';
  url: string;
  name: string;
};

/** 渲染用图片。宽高缺省时按原图显示。 */
export type ImageNode = {
  kind: 'image';
  url: string;
  name: string;
  width: number | null;
  height: number | null;
};

/** 渲染用图表。option 是普通对象，不绑定 echarts 类型。 */
export type EchartsNode = {
  kind: 'echarts';
  option: Record<string, unknown>;
};

/** 反问里的一条。没有 pluginId 时由当前对话回答。 */
export type AskMoreItem = {
  pluginId: number | null;
  question: string;
};

/** 渲染用反问。 */
export type AskMoreNode = {
  kind: 'askMore';
  items: AskMoreItem[];
};

/** 渲染用行内图标。宽高只用协议值。 */
export type IconNode = {
  kind: 'icon';
  url: string;
  width: number | null;
  height: number | null;
};

/** 一条视频。Web 播放用 sourceUrl。 */
export type VideoItem = {
  title: string;
  cover: string;
  sourceUrl: string;
  sourceMobileUrl: string;
};

/** 渲染用视频列表。最多 50 条。 */
export type VideoNode = {
  kind: 'video';
  items: VideoItem[];
};

/** 渲染用角标。redirect 保持协议原文。 */
export type SliceNode = {
  kind: 'slice';
  label: string;
  redirect: string;
};

/** 一颗操作按钮。 */
export type ButtonItem = {
  icon: string;
  floating: boolean;
  name: string;
  tips: string;
  redirect: string;
};

/** 渲染用按钮组。 */
export type ButtonNode = {
  kind: 'button';
  items: ButtonItem[];
};

/** 一条溯源资料。 */
export type SourceItem = {
  sortNo: string;
  sourceLogo: string;
  sourceName: string;
  title: string;
  summary: string;
  redirect: string;
};

/** 渲染用溯源集合。 */
export type SlicesNode = {
  kind: 'slices';
  title: string;
  alertTitle: string;
  items: SourceItem[];
};

/** 渲染用单条溯源。 */
export type SourceSliceNode = {
  kind: 'sourceSlice';
  item: SourceItem;
  redirect: string;
};

/** 渲染用数据卡片。 */
export type DataCardNode = {
  kind: 'dataCard';
  url: string;
  data: unknown;
};

/** 渲染用未完成文件。createdAt 为空时不按超时失败处理。 */
export type UndoneFileNode = {
  kind: 'undoneFile';
  fileName: string;
  security: string;
  taskId: string;
  progress: number | null;
  pollUrl: string;
  createdAt: number | null;
};

/** 渲染用二次确认。 */
export type ConfirmationNode = {
  kind: 'confirmation';
  questions: ConfirmationQuestion[];
};

/** 组树之后的块。process 与 hidden 不进入这棵树。 */
export type ChatBlock =
  | TextNode
  | FoldNode
  | FileNode
  | RecommendNode
  | ConfirmationNode
  | LinkNode
  | ImageNode
  | EchartsNode
  | AskMoreNode
  | IconNode
  | VideoNode
  | SliceNode
  | ButtonNode
  | SlicesNode
  | SourceSliceNode
  | DataCardNode
  | UndoneFileNode;

export type ChatProcessBlock = TextNode | FoldNode;

/** `reduceParts` 的结果。openDepth 大于 0 表示流还停在未闭合折叠里。 */
export type ReduceResult = {
  blocks: ChatBlock[];
  openDepth: number;
  statusText: string;
  /** 不展示、但留给后续上下文的 hidden 原文。 */
  hidden: string[];
};

/** 一条可渲染的对话消息。用户只有 text，助手用 blocks。 */
export type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  blocks: ChatBlock[];
  statusText: string;
  appName: string;
  streaming: boolean;
  openDepth: number;
  /** 不展示的 hidden 原文。当前请求体还不回传。 */
  hidden: string[];
  /** 这一轮流式归约树。只有正在接收的助手消息才有。 */
  tree?: StreamTree;
};

/** 一行真实流 JSON。`extend` 原样保留，渲染时再从里面读 eventId 和来源。 */
export interface StreamEvent {
  messageId: number;
  result: string;
  multiResult: string;
  finishReason: string;
  queryTime: number;
  extend: string;
}

/** 历史接口里的一块，字段比 RawPart 多，解析时只取用到的。 */
export type HistoryPart = {
  type?: string;
  content?: unknown;
  status?: number;
};

/** 历史列表中的一轮。rows 约定为时间倒序。 */
export type HistoryRow = {
  id?: number;
  question?: string;
  multiQuestion?: HistoryPart[];
  answer?: string;
  multiAnswer?: HistoryPart[];
  app?: { name?: string | null };
};

/** 历史接口外层。 */
export type HistoryPayload = {
  rows?: HistoryRow[] | null;
};
