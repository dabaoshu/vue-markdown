/**
 * AiChat 演示页。只用消息列和输入框，其余是这一页自己的业务。
 */
import { defineComponent } from 'vue';
import StaffShell from './staffShell';

const AiChatPage = defineComponent({
  name: 'AiChatPage',
  setup() {
    return () => (
      <section class="ai-page">
        <StaffShell />
      </section>
    );
  }
});

export default AiChatPage;
