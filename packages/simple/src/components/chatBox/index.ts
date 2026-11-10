/**
 * 对话核心是消息列、输入框，以及接在页面状态上的 ChatBox。
 * useChatState 只把流事件拼进当前回复。顶栏、欢迎、历史由业务自己组合。
 */
export { default as ChatBox } from './chat';
export type { ChatBoxExpose } from './chat';
export { useChatState } from './useChatState';
export type { ChatHistoryUpdate, ChatState } from './useChatState';
export { default as MessageInput } from './components/messageInput';
export type { ChatAgent, ComposerChip, ComposerFile, KnowledgeChip, MessageInputExpose, SkillChip } from './components/messageInput';
export { findAgentMention } from './components/messageInput';
export { buildChatRequest, requestBubbleText } from './chatRequest';
export type { ChatAdditionalHeader, ChatQuestionPart, ChatRequest, ChatRequestInput } from './chatRequest';
export type { Behavior, ChatBoxProps, ChatRef, ChatVariables, ComposeChatInput, ComposeChatResult, HistoryRecord, StartChatFnProps, StartChatResult } from './type';
