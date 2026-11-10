/**
 * 演示页的对话状态。消息、输入框和业务壳读同一份，不放进 ChatBox。
 */
import { computed, ref } from 'vue';
import type { ComposerChip, ComposerFile } from '../../components/chatBox/components/messageInput';
import type { ChatRequest } from '../../components/chatBox/chatRequest';
import type { ChatVariables, HistoryRecord } from '../../components/chatBox/type';
import { titleOf } from '../../components/chatBox/utils';
import { composePlainText } from '../data/composeUser';
import type { ChatMessage } from '../data/types';

/** 智问时的推理档位。 */
export type AskReason = '快速' | '思考';

/**
 * 建一份页面、消息列、输入框共用的对话状态。
 */
export function createChatStore() {
  /** 当前会话的消息。ChatBox.getChatHistories 读的就是这一份。 */
  const messages = ref<ChatMessage[]>([]);
  /** 输入框正文。消息列和输入框共用，发送后清空。 */
  const draft = ref('');
  /** 当前会话变量。resetVariables 写入，发起对话时带给 startChat。 */
  const variables = ref<ChatVariables>({});
  /** 待发送附件。切换智问/任务时由业务壳暂存或恢复。 */
  const files = ref<ComposerFile[]>([]);
  /** 已关联的知识库和技能芯片。有 @智能体时输入框不展示。 */
  const chips = ref<ComposerChip[]>([]);
  /** 已归档的历史会话。侧栏搜索和再次打开都读这里。 */
  const records = ref<HistoryRecord[]>([]);
  /** 历史侧栏的搜索词。 */
  const keyword = ref('');
  /** 历史侧栏是否展开。 */
  const historyOpen = ref(false);
  /** 任务模式。为 false 时是智问，工具栏会换成推理档位。 */
  const taskMode = ref(true);
  /** 联网是否打开。智问和任务模式都保留。 */
  const networkOn = ref(true);
  /** 当前是否正在回放。为 true 时发送按钮变成停止。 */
  const streaming = ref(false);
  /** 当前会话标题，取第一条用户消息。 */
  const title = ref('新对话');
  /** 当前会话 id。新对话归档后清空，留给后续接入真实会话。 */
  const chatId = ref('');
  /** 当前选中的大模型标识，对应请求里的 modelName。 */
  const modelName = ref('');
  /** 最近一次组好的业务对话入参。 */
  const lastRequest = ref<ChatRequest | null>(null);
  /** 智问模式的推理档位。 */
  const askReason = ref<AskReason>('快速');
  /** 当前选中的大模型在业务名单中的下标。 */
  const modelIndex = ref(0);

  /** 按关键词过滤后的历史列表。关键词为空时返回全部。 */
  const filtered = computed(() => {
    const text = keyword.value.trim();
    if (!text) return records.value;
    return records.value.filter((record) => record.title.includes(text));
  });

  /** 正在回放，或输入框里有正文、关联项、已就绪附件时，可以点击发送。 */
  const canSend = computed(
    () =>
      streaming.value ||
      composePlainText(draft.value).length > 0 ||
      chips.value.length > 0 ||
      files.value.some((file) => !file.loading)
  );

  /**
   * 替换当前会话消息，并按第一条用户话更新标题。
   * @param list 要显示的消息
   */
  function setMessages(list: ChatMessage[]): void {
    messages.value = list;
    title.value = list.length > 0 ? titleOf(list) : '新对话';
  }

  /**
   * 替换当前会话变量。
   * @param value 变量表
   */
  function setVariables(value: ChatVariables): void {
    variables.value = value;
  }

  /**
   * 把当前会话收进历史列表，再清空消息和输入。
   * @param current 要归档的消息。页面不持有消息列时由对话列传入。
   */
  function archiveCurrent(current: readonly ChatMessage[] = messages.value): void {
    if (current.length > 0) {
      records.value = [
        {
          id: `local-history-${Date.now()}`,
          day: '今天',
          title: titleOf(current.slice()),
          messages: current.slice()
        },
        ...records.value
      ];
    }
    messages.value = [];
    draft.value = '';
    historyOpen.value = false;
    title.value = '新对话';
    chatId.value = '';
  }

  return {
    messages,
    draft,
    variables,
    files,
    chips,
    records,
    keyword,
    historyOpen,
    taskMode,
    networkOn,
    streaming,
    title,
    chatId,
    modelIndex,
    modelName,
    askReason,
    lastRequest,
    filtered,
    canSend,
    setMessages,
    setVariables,
    archiveCurrent
  };
}

/** createChatStore 交出去的那包状态。 */
export type ChatStore = ReturnType<typeof createChatStore>;
