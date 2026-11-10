/**
 * 对话列里的线框图标。路径按参考页可见图形绘制。
 */
import { defineComponent } from 'vue';

const LineIcon = defineComponent({
  name: 'LineIcon',
  props: {
    d: {
      type: String,
      required: true
    }
  },
  setup(props) {
    return () => (
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path
          d={props.d}
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    );
  }
});

export default LineIcon;
