/**
 * 按源页的流式外观渲染一条协议消息。
 * 计时和阶段留在这里，思考步骤和完成后的回答各自封装。
 */
import { defineComponent, onUnmounted, ref, watch, type PropType } from 'vue';
import type { ChatMessage, FoldNode } from '../../../../aichat/data/types';
import type { AnswerAsk, AnswerNotify } from './parts/answerPart';
import '../../chat.scss';
import AnswerFoot from './answerFoot';
import ProcessBlock from './processBlock';
import { CARET, VfSvg } from './vfIcon';
import { formatDuration, phaseFoot, phaseHead, replyPhase } from './vfModel';
import ProcessStep from './processStep';

const clocks = new Map<string, number>();

const AiChatBlock = defineComponent({
  name: 'AiChatBlock',
  props: {
    message: {
      type: Object as PropType<ChatMessage>,
      required: true
    },
    ask: {
      type: Function as PropType<AnswerAsk>,
      default: () => {}
    },
    notify: {
      type: Function as PropType<AnswerNotify>,
      required: true
    }
  },
  setup(props) {
    const open = ref(true);
    const now = ref(Date.now());
    let timer = 0;

    /**
     * 生成过程中每秒刷新顶部计时。计时从思考正文出现开始。
     */
    const startClock = (): void => {
      if (timer) return;
      timer = window.setInterval(() => {
        now.value = Date.now();
        if (!props.message.streaming) {
          window.clearInterval(timer);
          timer = 0;
        }
      }, 1000);
    };

    if (props.message.streaming) startClock();
    watch(
      () => props.message.streaming,
      (streaming) => {
        if (streaming) startClock();
        else open.value = false;
      }
    );
    onUnmounted(() => {
      if (timer) window.clearInterval(timer);
    });

    const isRunning = (phase) => phase === 'thinking' || phase === 'executing';

    const getProcess = (message) =>
      message.blocks.find(
        (block, idx): block is FoldNode => block.kind === 'fold' && idx === 0
      ) ?? null;

    return () => {
      const message = props.message;
      // 寻找第一个fold
      const process = getProcess(message);
      const steps = process?.children ?? [];
      if (steps.length > 0 && !clocks.has(message.id))
        clocks.set(message.id, Date.now());
      const phase = replyPhase(message.streaming, steps);
      const origin = clocks.get(message.id);
      const elapsed = formatDuration(origin ? now.value - origin : 0);
      const head = phaseHead(phase, elapsed, process?.title ?? '');
      const showBody = open.value;
      const rest = message.blocks.filter((block) => block !== process);
      const headClass =
        phase === 'preparing'
          ? 'ai-think-head ai-thinking ai-state-preparing'
          : phase === 'done'
          ? 'ai-think-head ai-state-done'
          : 'ai-think-head ai-state-clock';
      const running = isRunning(phase);
      return (
        <div class='ai-chat'>
          {/* 处理过程 块*/}
          <div class={showBody ? 'ai-think' : 'ai-think collapsed'}>
            <button
              type='button'
              class={headClass}
              onClick={() => {
                if (phase === 'preparing') return;
                open.value = !open.value;
              }}
            >
              <span class='ai-think-word'>{head}</span>
              <span class='ai-caret'>
                <VfSvg d={CARET} />
              </span>
            </button>
            <div class='ai-think-body'>
              {steps.map((block, index) => (
                <ProcessStep
                  key={`${message.id}-${index}`}
                  block={block}
                  index={index}
                  streaming={message.streaming}
                  caret={message.streaming && index === steps.length - 1}
                />
              ))}
            </div>
          </div>
          {running ? (
            <div
              class='ai-think-head ai-thinking ai-status-foot'
              onClick={() => {
                open.value = !open.value;
              }}
            >
              <span class='ai-think-word'>
                {steps.length === 0 && rest.length === 0 && message.statusText
                  ? message.statusText
                  : phaseFoot(phase)}
              </span>
              <span class='ai-caret'>
                <VfSvg d={CARET} />
              </span>
            </div>
          ) : null}
          {phase === 'done' ? (
            <div class='ai-chat-process-done'>
              <ProcessBlock
                blocks={rest}
                notify={props.notify}
                ask={message.streaming ? () => {} : props.ask}
              />
              <AnswerFoot elapsed={elapsed} notify={props.notify} />
            </div>
          ) : null}
        </div>
      );
    };
  }
});

export default AiChatBlock;
