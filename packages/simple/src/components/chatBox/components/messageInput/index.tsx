/**
 * 对话输入框。只负责正文、发送，以及 @ 召唤智能体。
 * 知识库、技能的弹窗由外层通过 ref 上的事件接入，这里不打开弹窗。
 */
import { defineComponent, nextTick, ref, type PropType } from 'vue';
import { useAppInputMatch } from './useAppAutoSelect';
import '../../chat.scss';

/** 可被 @ 选中的智能体。名单由业务传入。 */
export interface ChatAgent {
  id: string;
  name: string;
  intro?: string;
  avatar?: string;
}

/** 父组件通过 ref 调用的输入框能力。知识库和技能只把事件交出去。 */
export interface MessageInputExpose {
  /** 通知外层打开知识库。 */
  openKnowledge: () => void;
  /** 通知外层打开技能。 */
  openSkill: () => void;
  /**
   * 写入唯一的 @智能体。已经有一个时不再写入。
   * @param name 智能体名称，可以带 @
   * @returns 是否写入成功
   */
  mentionAgent: (name: string) => boolean;
}

/**
 * 正文里已经写完整的 @智能体。名称后面是结尾、空格或换行才算一个。
 * @param text 输入正文
 * @param agents 允许 @ 的智能体
 */
export function findAgentMention(text: string, agents: readonly ChatAgent[]): string | null {
  for (const agent of agents) {
    const token = `@${agent.name.replace(/^@/, '')}`;
    let from = 0;
    while (from < text.length) {
      const at = text.indexOf(token, from);
      if (at < 0) break;
      const after = text.charAt(at + token.length);
      if (after === '' || after === ' ' || after === '\n') return token;
      from = at + token.length;
    }
  }
  return null;
}

/** 输入框里待发送的附件。fileKey 有值时作为协议里的文件标识。 */
export interface ComposerFile {
  id: string;
  name: string;
  size: number;
  loading?: boolean;
  fileKey?: string;
  systemDownloadUrl?: string;
  previewUrl?: string;
}

/** 知识库芯片上的协议字段。缺省时用芯片 id 和名称补齐。 */
export interface KnowledgeChip {
  createTime?: string;
  createUserName?: string;
  id?: string | number;
  intro?: string;
  labelName?: string;
  name?: string;
}

/** 技能芯片上的协议字段。缺省时名称用芯片文案，source 用 NW。 */
export interface SkillChip {
  skillName?: string;
  packageName?: string;
  source?: string;
  skillNameEn?: string;
}

/** 已关联的知识库或技能。 */
export interface ComposerChip {
  id: string;
  label: string;
  type: 'kb' | 'skill';
  knowledge?: KnowledgeChip;
  skill?: SkillChip;
}

/**
 * 知识库用书本，技能用闪电，和源页芯片一致。
 * @param type 关联类型
 */
function chipMark(type: ComposerChip['type']): string {
  switch (type) {
    case 'kb':
      return '📚';
    case 'skill':
      return '⚡';
    default: {
      const unknown: never = type;
      return unknown;
    }
  }
}

/**
 * 附件体积文案，和源页一样按 B / KB / MB 显示。
 * @param size 字节数
 */
function fileSizeLabel(size: number): string {
  if (size < 1024) return `${size}B`;
  if (size < 1048576) return `${(size / 1024).toFixed(1).replace(/\.0$/, '')}KB`;
  return `${(size / 1048576).toFixed(1).replace(/\.0$/, '')}MB`;
}

/**
 * 附件角标：表格、文档、PDF 用源页的色，其余取扩展名前三位。
 * @param name 文件名
 */
function fileBadge(name: string): { label: string; kind: string } {
  const ext = name.includes('.') ? (name.split('.').pop() ?? '').toLowerCase() : '';
  if (ext === 'xlsx' || ext === 'xls') return { label: 'X', kind: 'is-excel' };
  if (ext === 'doc' || ext === 'docx') return { label: 'W', kind: 'is-word' };
  if (ext === 'pdf') return { label: 'PDF', kind: 'is-pdf' };
  return { label: ext.toUpperCase().slice(0, 3) || 'FILE', kind: '' };
}

const MessageInput = defineComponent({
  name: 'MessageInput',
  props: {
    value: {
      type: String,
      required: true
    },
    streaming: {
      type: Boolean,
      default: false
    },
    placeholder: {
      type: String,
      default: '给 大瓦特·小智伴 发消息'
    },
    canSend: {
      type: Boolean,
      default: false
    },
    agents: {
      type: Array as PropType<ChatAgent[]>,
      default: () => []
    },
    files: {
      type: Array as PropType<ComposerFile[]>,
      default: () => []
    },
    chips: {
      type: Array as PropType<ComposerChip[]>,
      default: () => []
    }
  },
  emits: ['update:value', 'submit', 'selectAgent', 'removeFile', 'removeChip', 'knowledge', 'skill'],
  setup(props, { emit, expose, slots }) {
    const textareaRef = ref<HTMLTextAreaElement>();
    const {
      dropDownShowRef,
      dropDownValueRef,
      dropDownActivePositionRef,
      onInputValue,
      onKeydown: matchKeydown,
      onClick: matchClick,
      onCloseChange
    } = useAppInputMatch();

    /**
     * 正文里是否已经有一个完整的 @智能体。
     */
    const hasMention = (): boolean => findAgentMention(props.value, props.agents) != null;

    /**
     * 写入唯一的 @智能体。已经有一个时直接返回。
     * @param name 智能体名称，可以带 @
     */
    const mentionAgent = (name: string): boolean => {
      if (hasMention()) return false;
      const plain = name.replace(/^@/, '');
      const token = `@${plain}`;
      const current = props.value.trimEnd();
      emit('update:value', current ? `${current} ${token} ` : `${token} `);
      const agent = props.agents.find((item) => item.name.replace(/^@/, '') === plain);
      if (agent) emit('selectAgent', agent);
      return true;
    };

    expose({
      openKnowledge: () => emit('knowledge'),
      openSkill: () => emit('skill'),
      mentionAgent
    } satisfies MessageInputExpose);

    /**
     * 方向键交给 @ 匹配；Ctrl+A 全选；回车发送，Shift+回车换行。
     * @param event 键盘事件
     */
    const onKeydown = (event: KeyboardEvent): void => {
      if (hasMention()) onCloseChange();
      else matchKeydown(event);
      if (event.key === 'a' && event.ctrlKey) {
        (event.target as HTMLTextAreaElement | null)?.select();
      }
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        emit('submit');
      }
    };

    /**
     * 选中智能体后，把光标前的 @ 片段换成「@名称 」，留在正文里。
     * @param agent 选中的智能体
     */
    const selectAgent = (agent: ChatAgent): void => {
      const input = textareaRef.value;
      if (!input || dropDownActivePositionRef.value == null) return;
      const chars = input.value ? input.value.split('') : [];
      const endIdx = dropDownActivePositionRef.value;
      const startIdx = endIdx - dropDownValueRef.value.length - 1;
      if (startIdx < 0) return;
      const rest = chars.slice(0, startIdx).concat(chars.slice(endIdx)).join('');
      if (findAgentMention(rest, props.agents)) {
        onCloseChange();
        return;
      }
      const mention = `@${agent.name.replace(/^@/, '')} `;
      chars.splice(startIdx, endIdx - startIdx, ...mention.split(''));
      const next = chars.join('');
      emit('update:value', next);
      emit('selectAgent', agent);
      onCloseChange();
      nextTick(() => {
        const node = textareaRef.value;
        if (!node) return;
        const caret = startIdx + mention.length;
        node.focus();
        node.selectionStart = caret;
        node.selectionEnd = caret;
      });
    };

    return () => {
      const mentioned = hasMention();
      const keyword = dropDownValueRef.value;
      const agents = props.agents.filter((agent) => !keyword || agent.name.includes(keyword));
      return (
        <div class="mw-inputbar">
          {dropDownShowRef.value ? (
            <div class="mw-agent-drop">
              <div class="mw-agent-drop__title">选择智能体</div>
              {agents.length === 0 ? (
                <p class="mw-agent-drop__empty">暂无数据</p>
              ) : (
                <ul class="mw-agent-drop__list">
                  {agents.map((agent) => (
                    <li key={agent.id}>
                      <button type="button" class="mw-agent-drop__item" onClick={() => selectAgent(agent)}>
                        <span class="mw-agent-drop__name">{agent.name}</span>
                        {agent.intro ? <span class="mw-agent-drop__desc">{agent.intro}</span> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
          <div
            class={props.files.length ? 'mw-composer mw-has-pending' : 'mw-composer'}
            data-testid="staff-composer"
          >
            {props.files.length ? (
              <div class="mw-pending">
                {props.files.map((file) => {
                  const badge = fileBadge(file.name);
                  return (
                    <div key={file.id} class="mw-pending-card">
                      <span class={badge.kind ? `mw-pending-icon ${badge.kind}` : 'mw-pending-icon'}>{badge.label}</span>
                      <span class="mw-pending-detail">
                        <span class="mw-pending-name" title={file.name}>
                          {file.name}
                        </span>
                        <span class="mw-pending-meta">
                          {file.loading ? (
                            <>
                              <i class="mw-pending-spinner" />
                              准备中…
                            </>
                          ) : (
                            fileSizeLabel(file.size)
                          )}
                        </span>
                      </span>
                      <button
                        type="button"
                        class="mw-pending-remove"
                        aria-label={`移除附件 ${file.name}`}
                        onClick={() => emit('removeFile', file.id)}
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : null}
            {props.chips.length && !mentioned ? (
              <div class="mw-chipbar">
                {props.chips.map((chip) => (
                  <span key={chip.id} class={chip.type === 'kb' ? 'mw-refchip is-kb' : 'mw-refchip is-skill'}>
                    {chipMark(chip.type)} {chip.label}
                    <button
                      type="button"
                      class="mw-refchip-x"
                      aria-label={`移除${chip.label}`}
                      onClick={() => emit('removeChip', chip.id)}
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
            <textarea
              ref={textareaRef}
              class="mw-input"
              rows={3}
              value={props.value}
              placeholder={props.placeholder}
              disabled={props.streaming}
              onInput={(event) => {
                const next = (event.target as HTMLTextAreaElement).value;
                emit('update:value', next);
                if (findAgentMention(next, props.agents)) {
                  onCloseChange();
                  return;
                }
                onInputValue(event);
              }}
              onKeydown={onKeydown}
              onClick={(event) => {
                if (hasMention()) {
                  onCloseChange();
                  return;
                }
                matchClick(event);
              }}
            />
            <div class="mw-composer-tools">
              {slots.tools ? slots.tools() : null}
              <span class="mw-composer-spacer" />
              {slots.extra ? slots.extra() : null}
              <button
                type="button"
                class={props.streaming || props.canSend ? 'mw-round mw-send is-ready' : 'mw-round mw-send'}
                disabled={!props.canSend}
                aria-label={props.streaming ? '停止' : '发送'}
                onClick={() => emit('submit')}
              >
                {props.streaming ? (
                  <span class="mw-send-stop" />
                ) : (
                  <svg class="mw-send-plane" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M20.7 3.5 3.4 10.2c-.9.35-.9 1.55.02 1.86l6.4 2.17 2.17 6.35c.31.92 1.51.94 1.86.03l6.7-17.1Zm-9.9 9.6 6.2-5.9-4.95 7.15-.67 3.1-.99-2.87-2.83-.96 3.24-.52Z"
                      fill="currentColor"
                    />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>
      );
    };
  }
});

export default MessageInput;
