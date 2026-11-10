/**
 * 欢迎区头像。
 */
import { defineComponent } from 'vue';
import avatarUrl from '../assets/avatar.png';

const ChatAvatar = defineComponent({
  name: 'ChatAvatar',
  setup() {
    return () => <img class="mw-avatar" src={avatarUrl} alt="" />;
  }
});

export default ChatAvatar;
