/**
 * 完成态里的折叠块。子块继续用同一套入参。
 */
import { defineComponent, ref } from 'vue';
import { answerPartProps } from './answerPart';
import { renderAnswerPart } from './renderAnswerPart';

const FoldBlock = defineComponent({
  name: 'FoldBlock',
  props: answerPartProps,
  setup(props) {
    const open = ref<boolean | null>(null);
    return () => {
      const block = props.block;
      if (block.kind !== 'fold') return null;
      const expanded = open.value ?? block.expanded;
      return (
        <div class="vf-fold">
          <button
            type="button"
            class={expanded ? 'vf-proc' : 'vf-proc collapsed'}
            onClick={() => {
              open.value = !expanded;
            }}
          >
            {block.title || '展开'}
          </button>
          <div class="vf-proc-body">
            {block.children.map((child, index) =>
              renderAnswerPart(child, props.notify, props.ask, `${block.title}-${index}`)
            )}
          </div>
        </div>
      );
    };
  }
});

export default FoldBlock;
