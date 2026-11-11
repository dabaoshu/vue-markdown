/**
 * 反问。没有 pluginId 时仍把问题发给当前对话。
 */
import { defineComponent } from 'vue';
import { answerPartProps } from './answerPart';

const AskMoreBlock = defineComponent({
  name: 'AskMoreBlock',
  props: answerPartProps,
  setup(props) {
    return () => {
      const block = props.block;
      if (block.kind !== 'askMore') return null;
      return (
        <div class="ai-recommend">
          {block.items.map((item) => (
            <button
              type="button"
              key={item.question}
              onClick={() => {
                props.ask(item.question);
              }}
            >
              {item.question}
            </button>
          ))}
        </div>
      );
    };
  }
});

export default AskMoreBlock;
