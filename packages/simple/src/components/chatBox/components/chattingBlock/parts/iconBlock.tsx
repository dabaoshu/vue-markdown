/**
 * 行内图标。不可点击，尺寸只用协议宽高。
 */
import { defineComponent } from 'vue';
import { answerPartProps } from './answerPart';

const IconBlock = defineComponent({
  name: 'IconBlock',
  props: answerPartProps,
  setup(props) {
    return () => {
      const block = props.block;
      if (block.kind !== 'icon') return null;
      const style: Record<string, string> = {};
      if (block.width != null) style.width = `${block.width}px`;
      if (block.height != null) style.height = `${block.height}px`;
      return <img class="vf-icon" src={block.url} alt="" style={style} />;
    };
  }
});

export default IconBlock;
