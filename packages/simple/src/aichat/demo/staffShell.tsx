/**
 * 演示页把消息列、输入框和本页业务拼在一起。
 * 顶栏、欢迎、快捷入口、模式开关都不属于消息组件或输入框。
 */
import { defineComponent, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import modalityBlocks from '../data/bloks.json';
import { assistantMessage, userMessage } from '../data/messages';
import type { ChatBlock } from '../data/types';
import { streamFetch } from '../data/streamFetch';
import { createChatStore } from './store';
import {
  ChatBox,
  buildChatRequest,
  findAgentMention,
  requestBubbleText,
  type ChatAdditionalHeader,
  type ChatAgent,
  type ChatBoxExpose,
  type ComposerChip,
  type ComposerFile,
  type ComposeChatInput,
  type StartChatFnProps
} from '../../components/chatBox';
import ChatAvatar from '../../components/chatBox/components/chatAvatar';
import ChatController from './chatController';
import deepseekUrl from '../../components/chatBox/assets/deepseek.png';
import wattUrl from '../../components/chatBox/assets/watt.png';
import '../../components/chatBox/chat.scss';

const QUICK_ACTIONS = ['智听', '智写', 'AI速记', '智能阅办', '会议室预定'] as const;

const AGENTS = [
  { id: 'listen', name: '智听', intro: '听记与转写' },
  { id: 'write', name: '智写', intro: '文稿与材料' },
  { id: 'note', name: 'AI速记', intro: '会议纪要' },
  { id: 'read', name: '智能阅办', intro: '公文阅办' },
  { id: 'room', name: '会议室预定', intro: '会议室安排' }
];

const MODELS = [
  { name: 'DeepSeek-V4-Flash', short: 'DeepSeek-V4', modelId: '', desc: '轻量 MoE，快省兼顾强推理', icon: deepseekUrl },
  { name: '大瓦特-NLP-Qwen3.8', short: '大瓦特-NLP', modelId: '', desc: '强语义理解，文本解析稳定可靠', icon: wattUrl }
] as const;

const FILE_ACCEPT = 'image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.md,text/markdown';

const ASK_REASONS = [
  { id: '快速', symbol: '⚡', desc: '适用于大部分情况' },
  { id: '思考', symbol: '✧', desc: '擅长解决更难的题' }
] as const;

const MENTION_AGENTS: ChatAgent[] = [
  ...AGENTS,
  { id: 'hr', name: '大瓦特·人资小智' },
  { id: 'law', name: '大瓦特·法规小智' },
  { id: 'world', name: '大瓦特·智周万物' }
];

const PARTNERS = ['@大瓦特·人资小智', '@大瓦特·法规小智', '@大瓦特·智周万物'] as const;

const StaffShell = defineComponent({
  name: 'StaffShell',
  setup() {
    const store = createChatStore();
    const chatBoxRef = ref<ChatBoxExpose | null>(null);

    /**
     * 从会话变量里取出业务鉴权头。没有时请求只带平台默认值。
     * @param value 变量里的 additionalHeader
     */
    const readHeader = (value: unknown): ChatAdditionalHeader | undefined => {
      if (!value || typeof value !== 'object') return undefined;
      return value as ChatAdditionalHeader;
    };

    /**
     * 把输入、附件、芯片和 @智能体收成这一轮的业务请求。
     * @param input 对话列交出来的正文和历史
     */
    const composeChat = (input: ComposeChatInput) => {
      const mention = findAgentMention(input.inputVal, MENTION_AGENTS);
      const agent = MENTION_AGENTS.find((item) => `@${item.name.replace(/^@/, '')}` === mention);
      const request = buildChatRequest({
        chatId: input.chatId || store.chatId.value,
        turns: input.history.length,
        draft: input.inputVal,
        chips: store.chips.value,
        files: store.files.value,
        networkOn: store.networkOn.value,
        askReason: store.askReason.value,
        modelName: store.modelName.value,
        agentId: agent?.id ?? '0',
        header: readHeader(input.variables.additionalHeader)
      });
      const bubble = requestBubbleText(request);
      if (!bubble) return undefined;
      store.lastRequest.value = request;
      store.chips.value = [];
      store.files.value = store.files.value.filter((file) => file.loading);
      return { bubble, request, chatContent: request.question };
    };

    /**
     * 发起这一轮对话。开发环境由 streamFetch 回放样例。
     * @param payload 对话列交出来的本轮上下文
     */
    const startChat = (payload: StartChatFnProps) =>
      streamFetch({
        data: payload.request,
        abortSignal: payload.controller,
        onMessage: payload.generatingMessage
      }).then(({ responseText }) => ({
        responseText,
        isNewChat: payload.messages.length <= 2
      }));
    const taskFileDraft = ref<ComposerFile[] | null>(null);
    const taskChipDraft = ref<ComposerChip[] | null>(null);
    const attachOpen = ref(false);
    const partnerOpen = ref(false);
    const modelOpen = ref(false);
    const reasonOpen = ref(false);
    const fileRef = ref<HTMLInputElement>();
    let fileSeq = 0;

    /**
     * 知识库弹窗本次不做，点击只把事件交给外层。
     */
    const onKnowledge = (): void => {};

    /**
     * 技能弹窗本次不做，点击只把事件交给外层。
     */
    const onSkill = (): void => {};

    /**
     * 点空白处收起附件、模型和智问推理菜单。
     */
    const closeMenus = (): void => {
      attachOpen.value = false;
      modelOpen.value = false;
      reasonOpen.value = false;
      partnerOpen.value = false;
    };

    /**
     * 切到智问时收起任务工具，并先把待发附件收起来；切回任务时再放回去。
     * @param taskMode 是否进入任务模式
     */
    const setTaskMode = (taskMode: boolean): void => {
      if (store.taskMode.value && !taskMode) {
        taskFileDraft.value = store.files.value.slice();
        taskChipDraft.value = store.chips.value.slice();
        store.files.value = [];
        store.chips.value = [];
        attachOpen.value = false;
        modelOpen.value = false;
        partnerOpen.value = false;
      } else if (!store.taskMode.value && taskMode) {
        if (taskFileDraft.value) {
          store.files.value = taskFileDraft.value;
          taskFileDraft.value = null;
        }
        if (taskChipDraft.value) {
          store.chips.value = taskChipDraft.value;
          taskChipDraft.value = null;
        }
      }
      if (taskMode) reasonOpen.value = false;
      store.taskMode.value = taskMode;
    };

    onMounted(() => {
      document.addEventListener('click', closeMenus);
      if (new URLSearchParams(window.location.search).get('parts') !== '1') return;
      void nextTick(() => {
        chatBoxRef.value?.openHistory([
          userMessage('parts-user', '看看多模态回答'),
          assistantMessage({
            id: 'parts-assistant',
            blocks: modalityBlocks as ChatBlock[],
            streaming: false
          })
        ]);
      });
    });
    onBeforeUnmount(() => document.removeEventListener('click', closeMenus));

    /**
     * 打开本地文件或图片选择。云盘在源页里只提示未接入，这里同样只收起菜单。
     * @param kind 本地文件或图片
     */
    const chooseUpload = (kind: 'file' | 'image'): void => {
      attachOpen.value = false;
      const input = fileRef.value;
      if (!input) return;
      input.accept = kind === 'image' ? 'image/*' : FILE_ACCEPT;
      input.click();
    };

    /**
     * 选中的文件先显示「准备中」，约 0.9 秒后换成体积，和源页一致。
     * @param event 文件输入的 change
     */
    const onFiles = (event: Event): void => {
      const input = event.target as HTMLInputElement;
      const selected = Array.from(input.files ?? []).map((item) => ({
        id: `file-${++fileSeq}`,
        name: item.name,
        size: item.size,
        loading: true
      }));
      input.value = '';
      if (selected.length === 0) return;
      store.files.value = store.files.value.concat(selected);
      const pending = new Set(selected.map((item) => item.id));
      window.setTimeout(() => {
        store.files.value = store.files.value.map((item) =>
          pending.has(item.id) ? { ...item, loading: false } : item
        );
      }, 900);
    };

    /**
     * 通过输入框 ref 写入唯一的 @智能体。
     * @param name 带 @ 的智能体名称
     */
    const insertMention = (name: string): void => {
      chatBoxRef.value?.mentionAgent(name);
      partnerOpen.value = false;
    };

    return () => {
      const mentioned = findAgentMention(store.draft.value, MENTION_AGENTS) != null;
      return (
      <div class="mw-shell">
        <section class="mw-chat" data-testid="staff-chat">
          <ChatController
            historyOpen={store.historyOpen.value}
            onNewChat={() => chatBoxRef.value?.newChat()}
            onToggleHistory={() => {
              store.historyOpen.value = !store.historyOpen.value;
            }}
          />
          <ChatBox
            ref={chatBoxRef}
            store={store}
            agents={MENTION_AGENTS}
            showFileSelector
            showAppSelector
            isMainApp
            onComposeChat={composeChat}
            onStartChat={startChat}
            onKnowledge={onKnowledge}
            onSkill={onSkill}
            v-slots={{
              welcome: () => (
                <div class="mw-hero" data-testid="staff-welcome">
                  <ChatAvatar />
                  <h2>Hi，我是大瓦特·小智伴</h2>
                  <p>你的专属数字员工，工作提效好帮手</p>
                </div>
              ),
              quick: () => (
                <div class="mw-quick">
                  {QUICK_ACTIONS.map((label) => (
                    <button key={label} type="button">
                      {label}
                    </button>
                  ))}
                </div>
              ),
              tools: () => (
                <>
                  <div
                    class={attachOpen.value ? 'mw-attach open' : 'mw-attach'}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <button
                      type="button"
                      class="mw-round"
                      aria-label="添加文件或图片"
                      onClick={() => {
                        attachOpen.value = !attachOpen.value;
                        modelOpen.value = false;
                      }}
                    >
                      <span class="mw-add-symbol">＋</span>
                    </button>
                    {attachOpen.value ? (
                      <div class="mw-attach-menu">
                        {mentioned ? null : (
                          <button type="button" onClick={() => (attachOpen.value = false)}>
                            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                              <path
                                d="M5 18H4a3 3 0 0 1 0-6 5.5 5.5 0 0 1 10.7-1.3A4 4 0 1 1 17 18H9M12 15v6m-3-3 3-3 3 3"
                                stroke="currentColor"
                                stroke-width="1.6"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                              />
                            </svg>
                            <span>云盘文件</span>
                          </button>
                        )}
                        <button type="button" onClick={() => chooseUpload('file')}>
                          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path
                              d="M4 7h6l2 2h8v10H4zM12 17v-6m-3 3 3-3 3 3"
                              stroke="currentColor"
                              stroke-width="1.6"
                              stroke-linecap="round"
                              stroke-linejoin="round"
                            />
                          </svg>
                          <span>本地文件</span>
                        </button>
                        <button type="button" onClick={() => chooseUpload('image')}>
                          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <rect x="3.5" y="4" width="17" height="16" rx="2" stroke="currentColor" stroke-width="1.6" />
                            <circle cx="9" cy="9" r="1.4" stroke="currentColor" stroke-width="1.6" />
                            <path
                              d="m5 18 5-5 3 3 2-2 4 4"
                              stroke="currentColor"
                              stroke-width="1.6"
                              stroke-linecap="round"
                              stroke-linejoin="round"
                            />
                          </svg>
                          <span>图片</span>
                        </button>
                      </div>
                    ) : null}
                    <input ref={fileRef} class="mw-file-input" type="file" multiple accept={FILE_ACCEPT} onChange={onFiles} />
                  </div>
                  <div class="mw-seg" role="group" aria-label="对话模式">
                    <button
                      type="button"
                      class={store.taskMode.value ? '' : 'is-active'}
                      aria-pressed={!store.taskMode.value}
                      onClick={() => setTaskMode(false)}
                    >
                      智问模式
                    </button>
                    <button
                      type="button"
                      class={store.taskMode.value ? 'is-active' : ''}
                      aria-pressed={store.taskMode.value}
                      onClick={() => setTaskMode(true)}
                    >
                      任务模式
                    </button>
                  </div>
                  {store.taskMode.value ? null : (
                    <div class="mw-ask-reason" onClick={(event) => event.stopPropagation()}>
                      <button
                        type="button"
                        class="mw-ask-reason-trigger"
                        aria-haspopup="menu"
                        aria-expanded={reasonOpen.value}
                        onClick={() => {
                          reasonOpen.value = !reasonOpen.value;
                        }}
                      >
                        <span aria-hidden="true">{store.askReason.value === '思考' ? '✧' : '⚡'}</span>
                        <span>{store.askReason.value}</span>
                        <span class="mw-ask-reason-arrow">⌃</span>
                      </button>
                      {reasonOpen.value ? (
                        <div class="mw-ask-reason-menu" role="menu">
                          {ASK_REASONS.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              role="menuitemradio"
                              aria-checked={store.askReason.value === item.id}
                              onClick={() => {
                                store.askReason.value = item.id;
                                reasonOpen.value = false;
                              }}
                            >
                              <span class="mw-ask-reason-icon">{item.symbol}</span>
                              <span>
                                <strong>{item.id}</strong>
                                <small>{item.desc}</small>
                              </span>
                              <b>✓</b>
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  )}
                  <button
                    type="button"
                    class={store.networkOn.value ? 'mw-chip is-active' : 'mw-chip'}
                    aria-pressed={store.networkOn.value}
                    onClick={() => {
                      store.networkOn.value = !store.networkOn.value;
                    }}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" />
                    </svg>
                    <span>联网</span>
                  </button>
                  {mentioned ? null : (
                    <button type="button" class="mw-chip" onClick={() => chatBoxRef.value?.openKnowledge()}>
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M5 4h14v16H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM4 17h15M8 8h7" />
                      </svg>
                      <span>知识库</span>
                    </button>
                  )}
                  {store.taskMode.value && !mentioned ? (
                    <button type="button" class="mw-chip" onClick={() => chatBoxRef.value?.openSkill()}>
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="m4 20 11-11 3 3L7 23M14 5l1-3 1 3 3 1-3 1-1 3-1-3-3-1 3-1ZM20 14l.5-1.5L21 14l1.5.5-1.5.5-.5 1.5L20 15l-1.5-.5Z" />
                      </svg>
                      <span>技能</span>
                    </button>
                  ) : null}
                  {store.taskMode.value ? (
                    <div class="mw-partner" onClick={(event) => event.stopPropagation()}>
                      <button
                        type="button"
                        class={mentioned ? 'mw-chip is-active' : 'mw-chip'}
                        aria-pressed={mentioned}
                        aria-expanded={partnerOpen.value}
                        onClick={() => {
                          if (mentioned) return;
                          partnerOpen.value = !partnerOpen.value;
                          attachOpen.value = false;
                        }}
                      >
                        <b class="mw-at">@</b>
                        <span>数字员工</span>
                      </button>
                      {partnerOpen.value ? (
                        <div class="mw-partner-menu">
                          {PARTNERS.map((name) => (
                            <button key={name} type="button" onClick={() => insertMention(name)}>
                              {name}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </>
              ),
              extra: () => {
                if (!store.taskMode.value) return null;
                const current = MODELS[store.modelIndex.value] ?? MODELS[0];
                return (
                  <>
                    <div
                      class={modelOpen.value ? 'mw-model-wrap open' : 'mw-model-wrap'}
                      onClick={(event) => event.stopPropagation()}
                    >
                      <button
                        type="button"
                        class="mw-model"
                        aria-label="选择大模型"
                        aria-expanded={modelOpen.value}
                        onClick={() => {
                          modelOpen.value = !modelOpen.value;
                          attachOpen.value = false;
                        }}
                      >
                        <img class="mw-model-ico" src={current.icon} alt="" />
                        <span class="mw-model-name">{current.short}</span>
                        <span class="mw-model-caret">▾</span>
                      </button>
                      {modelOpen.value ? (
                        <div class="mw-model-menu">
                          {MODELS.map((item, index) => (
                            <button
                              key={item.name}
                              type="button"
                              class={index === store.modelIndex.value ? 'mw-model-option is-active' : 'mw-model-option'}
                              onClick={() => {
                                store.modelIndex.value = index;
                                store.modelName.value = item.modelId;
                                modelOpen.value = false;
                              }}
                            >
                              <img src={item.icon} alt="" />
                              <span class="mw-model-option-main">
                                <span class="mw-model-option-name">
                                  {item.name}
                                  <span class="mw-model-check">✓</span>
                                </span>
                                <span class="mw-model-option-desc">{item.desc}</span>
                              </span>
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    <button type="button" class="mw-round" aria-label="语音输入">
                      <svg class="mw-mic-ico" viewBox="0 0 24 24" aria-hidden="true">
                        <rect x="9" y="3" width="6" height="12" rx="3" />
                        <path d="M6 11v1a6 6 0 0 0 12 0v-1M12 18v3m-3 0h6" />
                      </svg>
                    </button>
                  </>
                );
              }
            }}
          />
          {store.historyOpen.value ? (
            <div class="mw-hist" data-testid="staff-history" role="dialog" aria-label="历史对话">
              <div class="mw-hist__bar">
                <strong>历史对话</strong>
                <button
                  type="button"
                  class="mw-hist__close"
                  onClick={() => {
                    store.historyOpen.value = false;
                  }}
                >
                  关闭
                </button>
              </div>
              <input
                class="mw-hist__search"
                value={store.keyword.value}
                placeholder="请输入搜索关键词"
                onInput={(event) => {
                  store.keyword.value = (event.target as HTMLInputElement).value;
                }}
              />
              {store.filtered.value.length === 0 ? (
                <p class="mw-empty">没有匹配的对话</p>
              ) : (
                <ul class="mw-hist__list">
                  {store.filtered.value.map((record) => (
                    <li key={record.id}>
                      <button type="button" class="mw-hist__row" onClick={() => chatBoxRef.value?.openHistory(record.messages)}>
                        <span class="mw-hist__title">{record.title}</span>
                        <span class="mw-hist__meta">{record.day}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </section>
      </div>
      );
    };
  }
});

export default StaffShell;
