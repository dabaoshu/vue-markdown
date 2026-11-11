/**
 * 回答正文。连续文本仍由归约层合并，这里只渲染 Markdown。
 */
import { defineComponent } from 'vue';
import VueMarkdown from '../../../../markdown';
import { answerPartProps } from './answerPart';

const TextBlock = defineComponent({
  name: 'TextBlock',
  props: answerPartProps,
  setup(props) {
    return () => {
      const block = props.block;
      if (block.kind !== 'text') return null;
      return (
        <div class="vf-markdown">
          <VueMarkdown source={block.content} />
        </div>
      );
    };
  }
});

export default TextBlock;
