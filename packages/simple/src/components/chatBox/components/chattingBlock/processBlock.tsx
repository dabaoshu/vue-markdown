/**
 * 完成后的回答正文。底栏放在外层消息里。
 */
import { defineComponent, type PropType } from 'vue';
import type { ChatBlock } from '../../../../aichat/data/types';
import { renderAnswerPart } from './parts/renderAnswerPart';
import type { AnswerAsk, AnswerNotify } from './parts/answerPart';

const ProcessBlock = defineComponent({
  name: 'ProcessBlock',
  props: {
    blocks: {
      type: Array as PropType<ChatBlock[]>,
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
    return () => (
      <div class="vf-secs">
        {props.blocks.map((block, index) =>
          renderAnswerPart(block, props.notify, props.ask, index)
        )}
      </div>
    );
  }
});

export default ProcessBlock;
