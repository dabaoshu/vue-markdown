/**
 * 数据卡片。地址和数据集交给 DataCard。
 */
import { defineComponent } from 'vue';
import { DataCard } from './dataCard';
import { answerPartProps } from './answerPart';

const DataCardBlock = defineComponent({
  name: 'DataCardBlock',
  props: answerPartProps,
  setup(props) {
    return () => {
      const block = props.block;
      if (block.kind !== 'dataCard') return null;
      return <DataCard source={{ url: block.url, data: block.data }} height={320} />;
    };
  }
});

export default DataCardBlock;
