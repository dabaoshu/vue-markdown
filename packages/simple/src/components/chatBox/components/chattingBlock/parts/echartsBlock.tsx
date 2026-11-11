/**
 * 图表。配置交给 EchartsCard。
 */
import { defineComponent } from 'vue';
import { EchartsCard } from './echartsCard';
import { answerPartProps } from './answerPart';

const EchartsBlock = defineComponent({
  name: 'EchartsBlock',
  props: answerPartProps,
  setup(props) {
    return () => {
      const block = props.block;
      if (block.kind !== 'echarts') return null;
      return <EchartsCard source={{ option: block.option }} height={280} />;
    };
  }
});

export default EchartsBlock;
