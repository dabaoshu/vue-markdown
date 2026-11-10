/**
 * 对话列用到的本地类型。协议消息仍来自 aichat 数据层。
 */
import type { ChatMessage, StreamEvent } from '../../aichat/data/types';
import type { ChatRequest } from './chatRequest';

/** 可再次打开的一轮对话。 */
export interface HistoryRecord {
  id: string;
  day: string;
  title: string;
  messages: ChatMessage[];
}

/** 滚动到底部时的行为，和元素 scrollTo 的 behavior 一致。 */
export type Behavior = 'smooth' | 'auto';

/** 当前会话上的变量。resetVariables 接受对象或 JSON 字符串。 */
export type ChatVariables = Record<string, unknown>;

/**
 * 页面把这一轮输入收成业务请求。
 * 对话列不读附件、芯片、模型和 @智能体。
 */
export type ComposeChatInput = {
  /** 输入框正文。 */
  inputVal: string;
  /** 插入本轮之前的消息。 */
  history: ChatMessage[];
  /** 已合并的会话变量。 */
  variables: ChatVariables;
  /** 当前会话 id。 */
  chatId?: string;
};

/** 页面组好的这一轮。bubble 为空表示没有可发送的内容。 */
export type ComposeChatResult = {
  /** 用户气泡文案。 */
  bubble: string;
  /** 业务对话入参。 */
  request: ChatRequest;
  /** 交给接口的用户正文。 */
  chatContent: string;
};

/**
 * 页面发起一轮对话时，对话列交出来的上下文。
 * 名称与 zgs StartChatFnProps 对齐，消息和请求用本仓库的类型。
 */
export type StartChatFnProps = {
  messages: ChatMessage[];
  /** 本轮用户正文。 */
  chatContent: string;
  /** 按业务对话接口组好的入参。 */
  request: ChatRequest;
  variables: ChatVariables;
  controller: AbortController;
  /** 每到一条流事件调用一次，由 useChatState 拼进最后一条回复。 */
  generatingMessage: (event: StreamEvent) => void;
};

/** onStartChat 正常结束时交回的结果。 */
export type StartChatResult = {
  responseText: string;
  /** 与 zgs 的 responseData 对应。本仓库的回复已由流事件拼完，调用方可以不传。 */
  responseData?: unknown;
  isNewChat?: boolean;
};

/**
 * 对话列对外的命令。页面通过 ref 重置历史、变量，或直接发送。
 * 方法名与 zgs ChatRef 对齐，历史项用本仓库的 ChatMessage。
 */
export type ChatRef = {
  getChatHistories: () => ChatMessage[];
  resetHistory: (history: ChatMessage[]) => void;
  resetVariables: (variables: ChatVariables | string) => void;
  scrollToBottom: (position?: Behavior) => void;
  sendPrompt: (question: string) => void;
  resetChat: (reason?: unknown) => void;
};

/**
 * 对话列的外部配置。名称与 zgs ChatBoxProps 对齐。
 * store、agents、url 是本仓库把状态和回放接进来的入口。
 */
export type ChatBoxProps = {
  /** 智能体头像。 */
  appAvatar?: string;
  /** 智能体名称。发送时作为助手消息的来源名。 */
  appName?: string;
  /** 智能体 id。能转成数字时写入请求的 appId。 */
  appId?: string;
  /** 用户头像。 */
  userAvatar?: string;
  /** 用户名称。 */
  userName?: string;
  /** 是否展示附件入口。 */
  showFileSelector?: boolean;
  /** 是否展示智能体选择。为 false 时输入框不接收 @。 */
  showAppSelector?: boolean;
  /** 为 false 时不允许发送。 */
  active?: boolean;
  /** 当前会话 id。优先于 store 里的 chatId。 */
  chatId?: string;
  /** 会话变量写入后通知页面。 */
  onUpdateVariable?: (variables: ChatVariables) => void;
  /**
   * 页面把输入、附件和会话变量收成业务请求。
   * 没有可发送内容时返回空。
   */
  onComposeChat?: (input: ComposeChatInput) => ComposeChatResult | undefined;
  /**
   * 页面自己发起这一轮对话，并把流事件交给 generatingMessage。
   */
  onStartChat?: (payload: StartChatFnProps) => Promise<StartChatResult>;
  /** 删除一条消息后通知页面。 */
  onDelMessage?: (payload: { contentId?: string; index: number }) => void;
  /** 反馈提示文案。 */
  feedbackTips?: string;
  /** 新建会话时通知页面。 */
  onCreateChat?: (payload?: unknown) => void;
  /** 消息列滚到顶部时继续取历史。 */
  getMoreHistory?: () => void;
  /** 是否处在项目开发里的智能体对话。 */
  isProjectMode?: boolean;
  /** 是否允许召唤智能体。 */
  isMainApp?: boolean;
  /** 开发模式。 */
  devMode?: boolean;
  /** 用户主动停掉、且回复还没有正文时显示的文案。 */
  fetchAbortText?: string;
};
