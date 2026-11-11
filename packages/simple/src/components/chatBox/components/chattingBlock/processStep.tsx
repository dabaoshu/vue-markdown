/**
 * 思考区里的一段：普通正文，或一条可展开的工具动作。
 */
import { defineComponent, onUnmounted, ref, type PropType } from 'vue';
import { parseToolIo } from '../../../../aichat/data/parseTool';
import type { ChatBlock } from '../../../../aichat/data/types';
import { CHEVRON, iconOf, VfSvg } from './vfIcon';
import { foldText, richText } from './vfModel';

const ProcessStep = defineComponent({
  name: 'ProcessStep',
  props: {
    block: {
      type: Object as PropType<ChatBlock>,
      required: true
    },
    index: {
      type: Number,
      required: true
    },
    streaming: {
      type: Boolean,
      required: true
    },
    caret: {
      type: Boolean,
      required: true
    }
  },
  setup(props) {
    const expanded = ref(false);
    const processOpen = ref(true);
    const copiedKey = ref('');
    let copiedTimer = 0;
    /**
     * 复制这一段已格式化的正文，并短暂改成「已复制」。
     * @param key 标记哪一块刚复制过
     * @param text 要写入剪贴板的正文
     */
    const copySection = async (key: string, text: string): Promise<void> => {
      try {
        await navigator.clipboard.writeText(text);
      } catch (error) {
        console.error('复制执行过程失败', error);
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', 'true');
        area.style.position = 'fixed';
        area.style.left = '-9999px';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
      }
      copiedKey.value = key;
      if (copiedTimer) window.clearTimeout(copiedTimer);
      copiedTimer = window.setTimeout(() => {
        copiedKey.value = '';
      }, 1600);
    };

    onUnmounted(() => {
      if (copiedTimer) window.clearTimeout(copiedTimer);
    });

    /**
     * 思考正文。多行用纯文本行，单行末尾在流式时带光标。
     * @param content 这一段原文
     */
    const renderText = (content: string) => {
      const chunks = content
        .split(/\n\n/)
        .filter((item) => item.trim().length > 0);
      return chunks.map((chunk, chunkIndex) => {
        const showCaret = props.caret && chunkIndex === chunks.length - 1;
        if (chunk.includes('\n')) {
          return (
            <div
              class='vf-plain vf-think-text'
              key={`${props.index}-${chunkIndex}`}
            >
              {chunk
                .split('\n')
                .filter((line) => line.length > 0)
                .map((line, lineIndex) => (
                  <div
                    class='vf-plain-line'
                    key={`${props.index}-${chunkIndex}-${lineIndex}`}
                  >
                    {line}
                  </div>
                ))}
            </div>
          );
        }
        return (
          <p class='vf-para vf-think-text' key={`${props.index}-${chunkIndex}`}>
            {chunk}
            {showCaret ? <i class='vf-type-caret' /> : null}
          </p>
        );
      });
    };

    return () => {
      const block = props.block;
      switch (block.kind) {
        case 'text':
          return renderText(block.content);
        case 'fold': {
          // if (block.style === 'think') return renderText(foldText(block));
          // if (block.style !== 'tool') return null;
          const isThink = block.style === 'think';
          const raw = foldText(block);

          const pending = props.streaming && raw.length === 0;
          const metaLine = raw.match(/^META:(.+)$/m)?.[1] ?? '';

          const sources = raw.includes('[[link:') && !raw.includes('```');
          const sections = sources ? [] : parseToolIo(raw);
          const icon = iconOf(block.title);
          return (
            <div
              class={
                pending
                  ? 'vf-action vf-busy collapsed'
                  : expanded.value
                  ? 'vf-action vf-done'
                  : 'vf-action vf-done collapsed'
              }
            >
              <div
                class='vf-step is-toggle'
                onClick={() => {
                  expanded.value = !expanded.value;
                }}
              >
                <VfSvg d={icon.d} extra={icon.extra} />
                <span class='vf-act-label'>{richText(block.title)}</span>
                {metaLine ? <span class='vf-meta'>{metaLine}</span> : null}
                <span class='vf-arrow'>
                  <VfSvg d={CHEVRON} />
                </span>
              </div>
              <div class='vf-action-detail'>
                {isThink ? <div class='vf-note'>{raw}</div> : null}
                {!isThink ? (
                  <div
                    class={processOpen.value ? 'vf-proc' : 'vf-proc collapsed'}
                    onClick={() => {
                      processOpen.value = !processOpen.value;
                    }}
                  >
                    执行过程
                    <span class='vf-proc-chev'>
                      <VfSvg d={CHEVRON} />
                    </span>
                  </div>
                ) : null}
                {sections.length > 0 ? (
                  <div class='vf-proc-body'>
                    {sections.map((section, sectionIndex) => {
                      const copyKey = `${props.index}-${sectionIndex}`;
                      return (
                        <div class='vf-block' key={copyKey}>
                          <div class='vf-code-head'>
                            <span>{section.label}</span>
                            <button
                              type='button'
                              class='vf-code-copy'
                              onClick={(event) => {
                                event.stopPropagation();
                                void copySection(copyKey, section.formatted);
                              }}
                            >
                              {copiedKey.value === copyKey ? '已复制' : '复制'}
                            </button>
                          </div>
                          <div class='vf-code-lines'>
                            {section.formatted
                              .split('\n')
                              .map((line, lineIndex) => (
                                <div key={`${copyKey}-${lineIndex}`}>
                                  {line}
                                </div>
                              ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </div>
          );
        }
        case 'file':
        case 'recommend':
        case 'confirmation':
        case 'link':
        case 'image':
        case 'echarts':
        case 'askMore':
        case 'icon':
        case 'video':
        case 'slice':
        case 'button':
        case 'slices':
        case 'sourceSlice':
        case 'dataCard':
        case 'undoneFile':
          return null;
        default: {
          const unknown: never = block;
          return unknown;
        }
      }
    };
  }
});

export default ProcessStep;
