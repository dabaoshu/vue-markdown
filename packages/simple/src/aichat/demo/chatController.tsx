/**
 * 演示页顶栏。业务按钮由外层决定点了做什么。
 */
import { defineComponent, type PropType } from 'vue';
import LineIcon from './lineIcon';

const ChatController = defineComponent({
  name: 'ChatController',
  props: {
    historyOpen: {
      type: Boolean,
      required: true
    },
    onNewChat: {
      type: Function as PropType<() => void>,
      required: true
    },
    onToggleHistory: {
      type: Function as PropType<() => void>,
      required: true
    }
  },
  setup(props) {
    return () => (
      <header class="mw-head">
        <h1 class="mw-name">大瓦特·小智伴</h1>
        <div class="mw-head__actions">
          <button type="button" class="mw-new" onClick={props.onNewChat}>
            <LineIcon d="M7 7h10v8H9l-2 2z" />
            新对话
          </button>
          <button type="button" class="mw-tool-text">
            <LineIcon d="M7 16h10M8 16V9a4 4 0 0 1 8 0v7" />
            AI云盘
          </button>
          <button type="button" class="mw-tool-text">
            <LineIcon d="M12 7v5l3 2M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14z" />
            定时任务
          </button>
          <button
            type="button"
            class="mw-icon-btn"
            aria-label="展开历史对话"
            aria-expanded={props.historyOpen}
            onClick={props.onToggleHistory}
          >
            <LineIcon d="M12 7v5l3 2M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14z" />
          </button>
        </div>
      </header>
    );
  }
});

export default ChatController;
