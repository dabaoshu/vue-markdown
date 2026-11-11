/**
 * 回答里的图片。有宽高时用协议值，并限制在回答列内。
 */
import { defineComponent } from 'vue';
import { answerPartProps } from './answerPart';

const ImageBlock = defineComponent({
  name: 'ImageBlock',
  props: answerPartProps,
  setup(props) {
    return () => {
      const block = props.block;
      if (block.kind !== 'image') return null;
      const style: Record<string, string> = { maxWidth: '100%' };
      if (block.width != null) style.width = `${block.width}px`;
      if (block.height != null) style.height = `${block.height}px`;
      return (
        <img
          class="vf-image"
          src={block.url}
          alt={block.name || ''}
          style={style}
        />
      );
    };
  }
});

export default ImageBlock;
