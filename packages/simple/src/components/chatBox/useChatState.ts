/**
 * 只负责拼装当前会话的消息。
 * 请求、中止和换会话由 ChatBox 处理，这里不发起请求。
 */
import { computed, type ComputedRef, type Ref } from 'vue';
import { assistantFromCursor } from '../../aichat/data/messages';
import { useState } from '../../hooks/useState';
import { appendStreamEvent } from '../../aichat/data/parseStream';
import type { ChatMessage, StreamEvent } from '../../aichat/data/types';

/** 替换消息列表时，可以直接给新列表，或基于上一份算出新列表。 */
export type ChatHistoryUpdate =
  | ChatMessage[]
  | ((prevState: ChatMessage[]) => ChatMessage[]);

/**
 * useChatState 交出去的拼装接口。
 * 名称和 zgs 的 ChatState 对齐，消息用本仓库的 ChatMessage。
 */
export type ChatState = {
  setChatHistory: (newState: ChatHistoryUpdate) => void;
  /** 把一条流事件写进最后一条助手消息上的归约树。 */
  generatingMessage: (event: StreamEvent) => void;
  /** 把最后一条消息标成结束。 */
  setChatHistoryFinish: (responseData?: unknown) => void;
  clearHistory: () => void;
  chatHistory: Ref<ChatMessage[]>;
  isChatting: ComputedRef<boolean>;
  getLastChatItem: () => ChatMessage | undefined;
};

/**
 * 建立一份只在内存里拼装的会话消息。
 */
export function useChatState(): ChatState {
  const [chatHistory, setChatHistoryState] = useState<ChatMessage[]>([]);

  /**
   * 替换当前消息。传入函数时，用上一份列表计算。
   * @param newState 新列表，或由上一份算出新列表的函数
   */
  const setChatHistory = (newState: ChatHistoryUpdate): void => {
    setChatHistoryState(newState);
  };

  /**
   * 把一条流事件写进最后一条助手消息自己的归约树。
   * @param event 刚收到的一行
   */
  const generatingMessage = (event: StreamEvent): void => {
    const list = chatHistory.value;
    const last = list[list.length - 1];
    const current = last?.role === 'assistant' ? last.tree : undefined;
    if (!last || !current) return;
    appendStreamEvent(current, event);
    debugger
    console.log('current', current, event);
    chatHistory.value = list.map((item, index) => {
      if (index !== list.length - 1) return item;
      return assistantFromCursor(last.id, current, {
        appName: current.fromApp || last.appName,
        streaming: !current.finished,
        tree: current
      });
    });
  };

  /**
   * 本轮结束。最后一条助手消息不再处于流式。
   * @param _responseData 与 zgs 签名对齐。本仓库的回复已经在流事件里拼完，不使用该参数
   */
  const setChatHistoryFinish = (_responseData?: unknown): void => {
    const list = chatHistory.value;
    chatHistory.value = list.map((item, index) => {
      if (index !== list.length - 1 || item.role !== 'assistant') return item;
      return { ...item, streaming: false };
    });
  };

  const isChatting = computed(() => {
    const last = chatHistory.value[chatHistory.value.length - 1];
    return Boolean(last && last.streaming);
  });

  /**
   * 清空当前消息。
   */
  const clearHistory = (): void => {
    setChatHistoryState([]);
  };

  /**
   * 取最后一条消息。没有消息时返回 undefined。
   */
  const getLastChatItem = (): ChatMessage | undefined => {
    const list = chatHistory.value;
    return list.length > 0 ? list[list.length - 1] : undefined;
  };

  return {
    setChatHistory,
    generatingMessage,
    setChatHistoryFinish,
    clearHistory,
    chatHistory,
    isChatting,
    getLastChatItem
  };
}
