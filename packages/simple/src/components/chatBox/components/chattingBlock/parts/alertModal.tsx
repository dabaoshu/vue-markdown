/**
 * redirect.alert 的遮罩。正文按 Markdown 渲染。
 */
import { defineComponent, type PropType } from 'vue';
import VueMarkdown from '../../../../markdown';

const AlertModal = defineComponent({
  name: 'AlertModal',
  props: {
    title: {
      type: String,
      required: true
    },
    markdown: {
      type: String,
      required: true
    },
    close: {
      type: Function as PropType<() => void>,
      required: true
    }
  },
  setup(props) {
    return () =>
      props.title || props.markdown ? (
        <div class="vf-mask" onClick={props.close}>
          <div
            class="vf-modal"
            onClick={(event) => {
              event.stopPropagation();
            }}
          >
            <button type="button" class="vf-modal-close" onClick={props.close}>
              ×
            </button>
            <h3>{props.title}</h3>
            <div class="vf-markdown">
              <VueMarkdown source={props.markdown} />
            </div>
          </div>
        </div>
      ) : null;
  }
});

export default AlertModal;
