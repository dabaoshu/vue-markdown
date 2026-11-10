/**
 * 对话底部的自由输入。推荐问和二次确认不经过这里，点选后直接成为用户消息。
 */
import { defineComponent, type PropType } from 'vue';
import { composePlainText } from '../../../../aichat/data/composeUser';

const UserComposer = defineComponent({
  name: 'UserComposer',
  props: {
    value: {
      type: String,
      required: true
    },
    disabled: {
      type: Boolean,
      default: false
    },
    onInput: {
      type: Function as PropType<(value: string) => void>,
      required: true
    },
    onSubmit: {
      type: Function as PropType<(text: string) => void>,
      required: true
    }
  },
  setup(props) {
    /**
     * 有可发送正文时交给外层。
     */
    const submit = (): void => {
      if (props.disabled) return;
      const text = composePlainText(props.value);
      if (!text) return;
      props.onSubmit(text);
    };

    return () => {
      const ready = composePlainText(props.value).length > 0 && !props.disabled;
      return (
        <form
          class="ai-composer"
          data-testid="user-composer"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <label class="ai-composer__label" for="ai-composer-input">
            你的输入
          </label>
          <textarea
            id="ai-composer-input"
            class="ai-composer__input"
            rows={3}
            value={props.value}
            disabled={props.disabled}
            placeholder="先在这里组织要发送的内容"
            onInput={(event) => {
              const target = event.target as HTMLTextAreaElement;
              props.onInput(target.value);
            }}
            onKeydown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                submit();
              }
            }}
          />
          <button class="ai-composer__send" type="submit" disabled={!ready}>
            发送
          </button>
        </form>
      );
    };
  }
});

export default UserComposer;
