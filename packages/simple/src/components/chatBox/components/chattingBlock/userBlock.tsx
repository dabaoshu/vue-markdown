/**
 * 用户消息。只显示已发送的正文。
 */
import { defineComponent, type PropType } from 'vue';
import type { ChatMessage } from '../../../../aichat/data/types';

const UserBlock = defineComponent({
  name: 'UserBlock',
  props: {
    message: {
      type: Object as PropType<ChatMessage>,
      required: true
    }
  },
  setup(props) {
    return () => <div class="vf-user-bubble">{props.message.text}</div>;
  }
});

export default UserBlock;
