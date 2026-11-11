/**
 * 按 kind 挑选渲染组件。每种组件收到的参数都相同。
 */
import type { VNodeChild } from 'vue';
import type { ChatBlock } from '../../../../../aichat/data/types';
import FileCard from '../fileCard';
import AskMoreBlock from './askMoreBlock';
import ButtonBlock from './buttonBlock';
import DataCardBlock from './dataCardBlock';
import EchartsBlock from './echartsBlock';
import FoldBlock from './foldBlock';
import IconBlock from './iconBlock';
import ImageBlock from './imageBlock';
import LinkBlock from './linkBlock';
import RecommendBlock from './recommendBlock';
import SliceBlock from './sliceBlock';
import SlicesBlock from './slicesBlock';
import SourceSliceBlock from './sourceSliceBlock';
import TextBlock from './textBlock';
import UndoneFileBlock from './undoneFileBlock';
import VideoBlock from './videoBlock';
import type { AnswerAsk, AnswerNotify } from './answerPart';

/**
 * 渲染回答区的一块。
 * @param block 当前块
 * @param notify 短时提示
 * @param ask 发出下一问
 * @param key 列表键
 */
export function renderAnswerPart(
  block: ChatBlock,
  notify: AnswerNotify,
  ask: AnswerAsk,
  key: string | number
): VNodeChild {
  const props = { block, notify, ask, key };
  switch (block.kind) {
    case 'text':
      return <TextBlock {...props} />;
    case 'file':
      return <FileCard {...props} />;
    case 'fold':
      return <FoldBlock {...props} />;
    case 'link':
      return <LinkBlock {...props} />;
    case 'image':
      return <ImageBlock {...props} />;
    case 'icon':
      return <IconBlock {...props} />;
    case 'slice':
      return <SliceBlock {...props} />;
    case 'sourceSlice':
      return <SourceSliceBlock {...props} />;
    case 'slices':
      return <SlicesBlock {...props} />;
    case 'recommend':
      return <RecommendBlock {...props} />;
    case 'askMore':
      return <AskMoreBlock {...props} />;
    case 'video':
      return <VideoBlock {...props} />;
    case 'button':
      return <ButtonBlock {...props} />;
    case 'echarts':
      return <EchartsBlock {...props} />;
    case 'dataCard':
      return <DataCardBlock {...props} />;
    case 'undoneFile':
      return <UndoneFileBlock {...props} />;
    case 'confirmation':
      return null;
    default: {
      const unknown: never = block;
      return unknown;
    }
  }
}
