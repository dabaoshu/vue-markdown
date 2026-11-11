/**
 * 独立超链接。文案优先用 name。
 */
import { defineComponent } from 'vue';
import { answerPartProps } from './answerPart';

const LinkBlock = defineComponent({
  name: 'LinkBlock',
  props: answerPartProps,
  setup(props) {
    return () => {
      const block = props.block;
      if (block.kind !== 'link') return null;
      return (
        <p class="vf-line">
          <a class="vf-hlink" href={block.url} target="_blank" rel="noopener noreferrer">
            {block.name || block.url}
          </a>
        </p>
      );
    };
  }
});

export default LinkBlock;
