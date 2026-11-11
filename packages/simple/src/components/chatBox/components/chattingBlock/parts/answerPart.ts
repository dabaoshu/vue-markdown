/**
 * 回答区每种模态共用的入参。
 */
import type { PropType } from 'vue';
import type { ChatBlock } from '../../../../../aichat/data/types';

/** 短时提示。 */
export type AnswerNotify = (text: string) => void;

/** 把推荐问或反问发给当前对话。 */
export type AnswerAsk = (question: string) => void;

/** 三个渲染组件都声明这一组 props。 */
export const answerPartProps = {
  block: {
    type: Object as PropType<ChatBlock>,
    required: true
  },
  notify: {
    type: Function as PropType<AnswerNotify>,
    required: true
  },
  ask: {
    type: Function as PropType<AnswerAsk>,
    required: true
  }
};
