/**
 * 思考区里的一段：普通正文，或一条可展开的工具动作。
 */
import { defineComponent, ref, type PropType } from 'vue';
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
    const processOpen = ref(false);
    console.log('props.block', props.block);
    /**
     * 思考正文。多行用纯文本行，单行末尾在流式时带光标。
     * @param content 这一段原文
     */
    const renderText = (content: string) => {
      const chunks = content.split(/\n\n/).filter((item) => item.trim().length > 0);
      return chunks.map((chunk, chunkIndex) => {
        const showCaret = props.caret && chunkIndex === chunks.length - 1;
        if (chunk.includes('\n')) {
          return (
            <div class="vf-plain vf-think-text" key={`${props.index}-${chunkIndex}`}>
              {chunk
                .split('\n')
                .filter((line) => line.length > 0)
                .map((line, lineIndex) => (
                  <div class="vf-plain-line" key={`${props.index}-${chunkIndex}-${lineIndex}`}>
                    {line}
                  </div>
                ))}
            </div>
          );
        }
        return (
          <p class="vf-para vf-think-text" key={`${props.index}-${chunkIndex}`}>
            {chunk}
            {showCaret ? <i class="vf-type-caret" /> : null}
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
          if (block.style !== 'tool') return null;
          const raw = foldText(block);
          const pending = props.streaming && raw.length === 0;
          const metaLine = raw.match(/^META:(.+)$/m)?.[1] ?? '';
          const note = raw
            .split('```')[0]
            .split('\n')
            .filter((line) => line && !line.startsWith('META:') && line !== 'PROC')
            .join('\n')
            .trim();
          const sources = raw.includes('[[link:') && !raw.includes('```');
          const hasProc = /(^|\n)PROC(\n|$)/.test(raw);
          const sections = sources ? [] : parseToolIo(raw);
          const icon = iconOf(block.title);
          return (
            <div class={pending ? 'vf-action vf-busy collapsed' : expanded.value ? 'vf-action vf-done' : 'vf-action vf-done collapsed'}>
              <div
                class="vf-step is-toggle"
                onClick={() => {
                  expanded.value = !expanded.value;
                }}
              >
                <VfSvg d={icon.d} extra={icon.extra} />
                <span class="vf-act-label">{richText(block.title)}</span>
                {metaLine ? <span class="vf-meta">{metaLine}</span> : null}
                <span class="vf-arrow">
                  <VfSvg d={CHEVRON} />
                </span>
              </div>
              <div class="vf-action-detail">
                {note ? <div class="vf-note">{note}</div> : null}
                {sources
                  ? raw
                      .split('\n')
                      .filter((line) => line.includes('[[link:'))
                      .map((line, lineIndex) => (
                        <div class={lineIndex === 0 ? 'vf-src vf-src-first' : 'vf-src'} key={`${props.index}-src-${lineIndex}`}>
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <circle cx="10.5" cy="10.5" r="6.5" />
                            <path d="M15.5 15.5L21 21" />
                          </svg>
                          <span>{richText(line)}</span>
                        </div>
                      ))
                  : null}
                {hasProc ? (
                  <div
                    class={processOpen.value ? 'vf-proc' : 'vf-proc collapsed'}
                    onClick={() => {
                      processOpen.value = !processOpen.value;
                    }}
                  >
                    执行过程
                    <span class="vf-proc-chev">
                      <VfSvg d={CHEVRON} />
                    </span>
                  </div>
                ) : null}
                {sections.length > 0 ? (
                  <div class="vf-proc-body">
                    {sections.map((section) => (
                      <div class="vf-block" key={section.label}>
                        <div class="vf-code-head">
                          <span>{section.label}</span>
                        </div>
                        <div class="vf-code-lines">
                          {section.formatted.split('\n').map((line, lineIndex) => (
                            <div key={`${section.label}-${lineIndex}`}>{line}</div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          );
        }
        case 'file':
        case 'recommend':
        case 'confirmation':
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
