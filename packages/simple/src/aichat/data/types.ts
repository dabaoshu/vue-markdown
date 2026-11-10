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
  | 'File'
  | 'recommend'
  | 'confirmation';

/**
 * 一条尚未组树的协议块。
 * `content` 在 fold / File / recommend / confirmation 上仍是 JSON 字符串。
 */
export type RawPart = {
  type: RawPartType;
  content: string;
  status: number;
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

/** 渲染用推荐问。 */
export type RecommendNode = {
  kind: 'recommend';
  items: string[];
};

/** 渲染用二次确认。 */
export type ConfirmationNode = {
  kind: 'confirmation';
  questions: ConfirmationQuestion[];
};

/** 组树之后的块。 */
export type ChatBlock =
  | TextNode
  | FoldNode
  | FileNode
  | RecommendNode
  | ConfirmationNode;

/** `reduceParts` 的结果。openDepth 大于 0 表示流还停在未闭合折叠里。 */
export type ReduceResult = {
  blocks: ChatBlock[];
  openDepth: number;
  statusText: string;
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
