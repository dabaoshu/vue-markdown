/**
 * 完成后的底栏：评价和本轮耗时。
 */
import { defineComponent, ref, type PropType } from 'vue';

const UP = 'M7 10v10H4V10h3zM7 10l4-7 1.2.7c.6.4.9 1.1.8 1.8L12.5 9H19a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7';
const DOWN = 'M7 14V4H4v10h3zM7 14l4 7 1.2-.7c.6-.4.9-1.1.8-1.8L12.5 15H19a2 2 0 0 0 2-2.3l-1.2-7A2 2 0 0 0 17.8 4H7';
const CLOCK = 'M12 7v5l3 2';

const AnswerFoot = defineComponent({
  name: 'AnswerFoot',
  props: {
    elapsed: {
      type: String,
      required: true
    },
    notify: {
      type: Function as PropType<(text: string) => void>,
      required: true
    }
  },
  setup(props) {
    const voted = ref<'' | 'up' | 'down'>('');

    /**
     * 记下这一轮评价，并给出短时提示。
     * @param kind 有帮助或没帮助
     */
    const vote = (kind: 'up' | 'down'): void => {
      voted.value = kind;
      props.notify(kind === 'up' ? '感谢反馈，已记录「有帮助」' : '感谢反馈，已记录「没帮助」');
    };

    return () => (
      <div class="vf-foot">
        <button
          type="button"
          class={voted.value === 'up' ? 'vf-voted' : ''}
          title="有帮助"
          onClick={() => {
            vote('up');
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={UP} />
          </svg>
        </button>
        <button
          type="button"
          class={voted.value === 'down' ? 'vf-voted' : ''}
          title="没帮助"
          onClick={() => {
            vote('down');
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={DOWN} />
          </svg>
        </button>
        <span class="vf-timechip">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d={CLOCK} />
          </svg>
          <span>{props.elapsed}</span>
        </span>
      </div>
    );
  }
});

export default AnswerFoot;
