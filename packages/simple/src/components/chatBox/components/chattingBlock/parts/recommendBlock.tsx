/**
 * 推荐问。点击后发给当前对话。
 */
import { defineComponent } from 'vue';
import { answerPartProps } from './answerPart';

const RecommendBlock = defineComponent({
  name: 'RecommendBlock',
  props: answerPartProps,
  setup(props) {
    return () => {
      const block = props.block;
      if (block.kind !== 'recommend') return null;
      return (
        <div class="ai-recommend">
          {block.items.map((item) => (
            <button
              type="button"
              key={item}
              onClick={() => {
                props.ask(item);
              }}
            >
              {item}
            </button>
          ))}
        </div>
      );
    };
  }
});

export default RecommendBlock;
