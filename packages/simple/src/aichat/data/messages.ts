/**
 * 对话消息的组装。历史和流式都从这里生成 ChatMessage，避免两处手写同一组字段。
 */
import type { StreamTree } from './parseStream';
import type { ChatBlock, ChatMessage } from './types';

/**
 * 用户消息。没有块树。
 * @param id 消息 id
 * @param text 气泡原文
 */
export function userMessage(id: string, text: string): ChatMessage {
  return {
    id,
    role: 'user',
    text,
    blocks: [],
    statusText: '',
    appName: '',
    streaming: false,
    openDepth: 0,
    hidden: []
  };
}

/**
 * 归约光标或整段归约结果。有 stack 时深度取栈长。
 */
export type MessageCursor = {
  blocks: ChatBlock[];
  statusText: string;
  hidden?: string[];
  stack?: readonly unknown[];
  openDepth?: number;
};

/**
 * 从归约光标生成助手消息。历史整段和流式逐条都走这里。
 * @param id 消息 id
 * @param cursor 块树、状态文案，以及未闭合折叠
 * @param options 来源应用名，以及是否还在接收
 */
export function assistantFromCursor(
  id: string,
  cursor: MessageCursor,
  options?: { appName?: string; streaming?: boolean; tree?: StreamTree }
): ChatMessage {
  return assistantMessage({
    id,
    blocks: cursor.blocks,
    statusText: cursor.statusText,
    hidden: cursor.hidden,
    appName: options?.appName,
    streaming: options?.streaming,
    openDepth: cursor.stack ? cursor.stack.length : (cursor.openDepth ?? 0),
    tree: options?.tree
  });
}

/**
 * 助手消息。正文在 blocks 里。
 * @param fields 标识、块树和流式状态
 */
export function assistantMessage(fields: {
  id: string;
  blocks: ChatBlock[];
  statusText?: string;
  hidden?: string[];
  appName?: string;
  streaming?: boolean;
  openDepth?: number;
  /** 流式占位消息带上归约树，后续事件写进同一棵树。 */
  tree?: StreamTree;
}): ChatMessage {
  return {
    id: fields.id,
    role: 'assistant',
    text: '',
    blocks: fields.blocks,
    statusText: fields.statusText ?? '',
    hidden: fields.hidden ?? [],
    appName: fields.appName ?? '',
    streaming: fields.streaming ?? false,
    openDepth: fields.openDepth ?? 0,
    tree: fields.tree
  };
}

/**
 * 这条消息之后是否已有用户回复。有回复说明二次确认已经提交。
 * @param messages 正序对话
 * @param index 当前消息下标
 */
export function isConfirmationAnswered(messages: readonly ChatMessage[], index: number): boolean {
  for (let cursor = index + 1; cursor < messages.length; cursor += 1) {
    if (messages[cursor]?.role === 'user') return true;
  }
  return false;
}
