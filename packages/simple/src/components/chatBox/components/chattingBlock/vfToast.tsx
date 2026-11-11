/**
 * 短时提示。没有文案时不占位。
 */
import { defineComponent } from 'vue';

const VfToast = defineComponent({
  name: 'VfToast',
  props: {
    text: {
      type: String,
      default: ''
    }
  },
  setup(props) {
    return () => (props.text ? <div class="vf-toast">{props.text}</div> : null);
  }
});

export default VfToast;
