/**
 * 对话列。消息和输入框读写外部 store。
 * 流事件交给 useChatState 拼进当前回复，请求交给页面的 onStartChat。
 */
import {
  defineComponent,
  onUnmounted,
  ref,
  toRaw,
  watch,
  type PropType
} from 'vue';
import { ElMessage } from 'element-plus';
import { throttle } from 'lodash';
import { assistantMessage, userMessage } from '../../aichat/data/messages';
import { createStreamTree } from '../../aichat/data/parseStream';
import type { ChatMessage } from '../../aichat/data/types';
import AiChatBlock from './components/chattingBlock/aiChatBlock';
import UserBlock from './components/chattingBlock/userBlock';
import VfToast from './components/chattingBlock/vfToast';
import MessageInput, {
  type ChatAgent,
  type MessageInputExpose
} from './components/messageInput';
import type { ChatStore } from '../../aichat/demo/store';
import type { Behavior, ChatBoxProps, ChatRef, ChatVariables } from './type';
import { useChatState } from './useChatState';
import { titleOf } from './utils';

/**
 * 按角色渲染一条消息。用户走气泡，助手走 AiChatBlock。
 * @param message 已归约的消息
 * @param ask 把推荐问发回当前对话
 * @param notify 短时提示，由对话列统一展示
 */
function renderMessage(
  message: ChatMessage,
  ask: (question: string) => void,
  notify: (text: string) => void
) {
  switch (message.role) {
    case 'user':
      return <UserBlock key={message.id} message={message} />;
    case 'assistant':
      return (
        <AiChatBlock
          key={message.id}
          message={message}
          ask={ask}
          notify={notify}
        />
      );
    default: {
      const unknown: never = message.role;
      return unknown;
    }
  }
}

/** ChatBox ref 同时带上输入框的知识库、技能和 @ 入口，以及换会话。 */
export type ChatBoxExpose = ChatRef &
  MessageInputExpose & {
    /** 中止回放，并把当前会话收进历史。 */
    newChat: () => void;
    /**
     * 打开一条已有会话。
     * @param history 要显示的消息
     * @param variables 会话变量
     */
    openHistory: (
      history: ChatMessage[],
      variables?: ChatVariables | string
    ) => void;
  };

const ChatBox = defineComponent({
  name: 'ChatBox',
  props: {
    store: {
      type: Object as PropType<ChatStore>,
      required: true
    },
    agents: {
      type: Array as PropType<ChatAgent[]>,
      default: () => []
    },
    appAvatar: {
      type: String as PropType<ChatBoxProps['appAvatar']>,
      default: undefined
    },
    appName: {
      type: String as PropType<ChatBoxProps['appName']>,
      default: undefined
    },
    appId: {
      type: String as PropType<ChatBoxProps['appId']>,
      default: undefined
    },
    userAvatar: {
      type: String as PropType<ChatBoxProps['userAvatar']>,
      default: undefined
    },
    userName: {
      type: String as PropType<ChatBoxProps['userName']>,
      default: undefined
    },
    showFileSelector: {
      type: Boolean as PropType<ChatBoxProps['showFileSelector']>,
      default: false
    },
    showAppSelector: {
      type: Boolean as PropType<ChatBoxProps['showAppSelector']>,
      default: false
    },
    active: {
      type: Boolean as PropType<ChatBoxProps['active']>,
      default: true
    },
    chatId: {
      type: String as PropType<ChatBoxProps['chatId']>,
      default: undefined
    },
    onUpdateVariable: {
      type: Function as PropType<ChatBoxProps['onUpdateVariable']>,
      default: undefined
    },
    onComposeChat: {
      type: Function as PropType<ChatBoxProps['onComposeChat']>,
      default: undefined
    },
    onStartChat: {
      type: Function as PropType<ChatBoxProps['onStartChat']>,
      default: undefined
    },
    onDelMessage: {
      type: Function as PropType<ChatBoxProps['onDelMessage']>,
      default: undefined
    },
    onCreateChat: {
      type: Function as PropType<ChatBoxProps['onCreateChat']>,
      default: undefined
    },
    getMoreHistory: {
      type: Function as PropType<ChatBoxProps['getMoreHistory']>,
      default: undefined
    },
    isProjectMode: {
      type: Boolean as PropType<ChatBoxProps['isProjectMode']>,
      default: false
    },
    isMainApp: {
      type: Boolean as PropType<ChatBoxProps['isMainApp']>,
      default: false
    },
    devMode: {
      type: Boolean as PropType<ChatBoxProps['devMode']>,
      default: false
    },
    fetchAbortText: {
      type: String as PropType<ChatBoxProps['fetchAbortText']>,
      default: undefined
    }
  },
  emits: ['knowledge', 'skill'],
  setup(props, { emit, expose, slots }) {
    const bodyRef = ref<HTMLElement | null>(null);
    const inputRef = ref<MessageInputExpose | null>(null);
    const toast = ref('');
    let toastTimer = 0;

    /**
     * 短时提示。整列只留一份，不放进单条回答。
     * @param text 提示文案
     */
    const showToast = (text: string): void => {
      toast.value = text;
      if (toastTimer) window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => {
        toast.value = '';
      }, 2200);
    };
    const {
      chatHistory: chatHistoryRef,
      isChatting: isChattingRef,
      setChatHistoryFinish,
      generatingMessage,
      setChatHistory,
      getLastChatItem,
      clearHistory
    } = useChatState();
    let seq = 0;
    let abort: AbortController | null = null;

    watch(
      () => props.chatId,
      (next, prev) => {
        if (next === undefined || next === prev) return;
        props.store.chatId.value = next;
        if (prev !== undefined && isChattingRef.value) resetChat();
      }
    );

    /**
     * 把消息列滚到底。
     * @param position 滚动行为
     */
    const scrollToBottom = (position: Behavior = 'auto'): void => {
      const node = bodyRef.value;
      if (!node) return;
      node.scrollTo({ top: node.scrollHeight, behavior: position });
    };

    /** 用户还贴在底部时，新内容才跟着往下滚。 */
    let followBottom = true;

    /**
     * 回放过程中节流滚到底。用户往上翻之后不再打断。
     */
    const generatingScroll = throttle(() => {
      if (!followBottom || !bodyRef.value) return;
      scrollToBottom('auto');
    }, 100);

    /**
     * 当前会话的消息。返回原始数组，避免把 ref 交出去。
     */
    const getChatHistories = (): ChatMessage[] => toRaw(chatHistoryRef.value);

    /**
     * 用外部历史替换当前消息。
     * @param history 要显示的消息
     */
    const resetHistory = (history: ChatMessage[]): void => {
      setChatHistory(Array.isArray(history) ? history : []);
    };

    /**
     * 写入会话变量。字符串按 JSON 解析。
     * @param variables 对象或 JSON 字符串
     */
    const resetVariables = (variables: ChatVariables | string): void => {
      if (typeof variables !== 'string') {
        props.store.setVariables(variables ?? {});
        props.onUpdateVariable?.({ ...(variables ?? {}) });
        return;
      }
      try {
        const parsed = JSON.parse(variables) as unknown;
        props.store.setVariables(
          parsed && typeof parsed === 'object' ? (parsed as ChatVariables) : {}
        );
      } catch (error) {
        console.error(error);
        props.store.setVariables({});
      }
      props.onUpdateVariable?.({ ...props.store.variables.value });
    };

    /**
     * 中止当前回放。已生成的消息保留。
     */
    const resetChat = (): void => {
      abort?.abort('reset');
      abort = null;
      setChatHistoryFinish();
    };

    /**
     * 把正在回放的一轮收到最后一帧。
     */
    const finish = (): void => {
      abort?.abort('finish');
    };

    onUnmounted(() => {
      generatingScroll.cancel();
      if (toastTimer) window.clearTimeout(toastTimer);
      resetChat();
    });

    /**
     * 回复还没有正文时，用主动终止的文案补上最后一条助手消息。
     */
    const writeAbortText = (): void => {
      const text = props.fetchAbortText;
      if (!text) return;
      const last = getLastChatItem();
      if (
        !last ||
        last.role !== 'assistant' ||
        last.blocks.length > 0 ||
        last.text
      )
        return;
      setChatHistory((list) =>
        list.map((item, index) =>
          index === list.length - 1
            ? {
                ...item,
                blocks: [{ kind: 'text', content: text }],
                streaming: false
              }
            : item
        )
      );
    };

    /**
     * 消息列滚到顶时，向页面继续要历史。
     */
    const onBodyScroll = (event: Event): void => {
      const node = bodyRef.value;
      if (!node) return;
      if (event.isTrusted) {
        const distance = node.scrollHeight - node.scrollTop - node.clientHeight;
        followBottom = distance < 150;
      }
      if (!props.getMoreHistory || node.scrollTop > 0) return;
      props.getMoreHistory();
    };

    /**
     * 失败对象上如果带了已生成文本，就保留这轮消息。
     * @param error 捕获到的值
     */
    const responseTextOf = (error: unknown): string => {
      if (!error || typeof error !== 'object' || !('responseText' in error))
        return '';
      const text = (error as { responseText?: unknown }).responseText;
      return typeof text === 'string' ? text : '';
    };

    /**
     * 写入用户消息并回放本轮回复。
     * 业务请求由页面的 onComposeChat 组好，这里只插入一问一答再交给 onStartChat。
     * @param variables 这一轮额外带上的会话变量
     * @param inputVal 输入框正文
     * @param history 插入前的消息
     * @param callback 消息插入并清空输入后调用
     */
    const sendPrompt = async (
      variables: ChatVariables = {},
      inputVal = '',
      history: ChatMessage[] = chatHistoryRef.value,
      callback?: () => void
    ): Promise<void> => {
      const store = props.store;
      const startChat = props.onStartChat;
      const composeChat = props.onComposeChat;
      const merged: ChatVariables = { ...variables, ...store.variables.value };
      if (props.active === false || !startChat || !composeChat) return;
      if (isChattingRef.value) {
        ElMessage.warning('正在聊天中...请等待结束');
        return;
      }
      const loader = merged.loadChatList;
      delete merged.loadChatList;
      const composed = composeChat({
        inputVal,
        history,
        variables: merged,
        chatId: props.chatId
      });
      if (!composed?.bubble) {
        ElMessage.warning('内容为空');
        return;
      }
      seq += 1;
      let inserted: ChatMessage[] = [
        userMessage(`local-${seq}`, composed.bubble),
        assistantMessage({
          id: `stream-${seq}`,
          blocks: [],
          streaming: true,
          appName: props.appName,
          tree: createStreamTree()
        })
      ];
      if (typeof loader === 'function') {
        const replyTree = inserted[inserted.length - 1]?.tree;
        inserted = (loader as (list: ChatMessage[]) => ChatMessage[])(inserted);
        const reply = inserted[inserted.length - 1];
        if (reply?.role === 'assistant' && !reply.tree && replyTree) {
          inserted = [...inserted.slice(0, -1), { ...reply, tree: replyTree }];
        }
      }
      const newChatList = [...history, ...inserted];
      setChatHistory(newChatList);
      store.draft.value = '';
      callback?.();
      followBottom = true;
      window.setTimeout(() => scrollToBottom('auto'), 100);
      const ctrl = new AbortController();
      abort = ctrl;
      try {
        const result = await startChat({
          messages: newChatList.slice(),
          chatContent: composed.chatContent,
          request: composed.request,
          variables: merged,
          controller: ctrl,
          generatingMessage: (event) => {
            if (ctrl.signal.aborted && ctrl.signal.reason !== 'finish') return;
            generatingMessage(event);
            generatingScroll();
          }
        });
        if (abort !== ctrl) return;
        setChatHistoryFinish(result.responseData);
        writeAbortText();
        abort = null;
        store.title.value = titleOf(chatHistoryRef.value);
        window.setTimeout(() => generatingScroll(), 100);
      } catch (error: unknown) {
        console.error(error);
        ElMessage.error('对话失败');
        if (!responseTextOf(error)) {
          store.draft.value = inputVal;
          setChatHistory(newChatList.slice(0, newChatList.length - 2));
        }
        setChatHistoryFinish();
        if (abort === ctrl) abort = null;
      }
    };

    /**
     * 打开一条已有会话：先停掉回放，再写入历史和变量。
     * @param history 要显示的消息
     * @param variables 会话变量
     */
    const openHistory = (
      history: ChatMessage[],
      variables: ChatVariables | string = {}
    ): void => {
      resetChat();
      resetHistory(history);
      resetVariables(variables);
      props.store.historyOpen.value = false;
    };

    /**
     * 新对话：中止回放，并把当前会话收进历史。
     */
    const newChat = (): void => {
      resetChat();
      props.store.archiveCurrent(chatHistoryRef.value);
      clearHistory();
      props.onCreateChat?.();
    };

    expose({
      getChatHistories,
      resetHistory,
      resetVariables,
      scrollToBottom,
      sendPrompt: (question: string) => {
        void sendPrompt({}, question);
      },
      resetChat: () => resetChat(),
      newChat,
      openHistory,
      openKnowledge: () => inputRef.value?.openKnowledge(),
      openSkill: () => inputRef.value?.openSkill(),
      mentionAgent: (name: string) =>
        inputRef.value?.mentionAgent(name) ?? false
    } satisfies ChatBoxExpose);

    return () => {
      const store = props.store;
      const chatting = isChattingRef.value;
      const talking = chatHistoryRef.value.length > 0;
      return (
        <>
          <div
            class={talking ? 'mw-body mw-body--talk' : 'mw-body'}
            ref={bodyRef}
            onScroll={onBodyScroll}
          >
            {talking ? (
              <div class="vf-thread">
                {chatHistoryRef.value.map((message) =>
                  renderMessage(
                    message,
                    (question) => {
                      void sendPrompt({}, question);
                    },
                    showToast
                  )
                )}
              </div>
            ) : (
              slots.welcome?.()
            )}
          </div>
          {slots.quick?.()}
          <MessageInput
            ref={inputRef}
            value={store.draft.value}
            streaming={chatting}
            canSend={store.canSend.value || chatting}
            agents={props.agents}
            files={store.files.value}
            chips={store.chips.value}
            onUpdate:value={(value: string) => {
              store.draft.value = value;
            }}
            onSubmit={() => {
              if (chatting) {
                finish();
                return;
              }
              void sendPrompt({}, store.draft.value);
            }}
            onRemoveFile={(id: string) => {
              store.files.value = store.files.value.filter(
                (file) => file.id !== id
              );
            }}
            onRemoveChip={(id: string) => {
              store.chips.value = store.chips.value.filter(
                (chip) => chip.id !== id
              );
            }}
            onKnowledge={() => emit('knowledge')}
            onSkill={() => emit('skill')}
            v-slots={{
              tools: () => slots.tools?.(),
              extra: () => slots.extra?.()
            }}
          />
          <VfToast text={toast.value} />
        </>
      );
    };
  }
});

export default ChatBox;
