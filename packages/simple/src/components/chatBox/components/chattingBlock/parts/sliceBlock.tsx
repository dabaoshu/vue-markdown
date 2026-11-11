/**
 * 角标。点击后走 redirect。
 */
import { defineComponent } from 'vue';
import AlertModal from './alertModal';
import { answerPartProps } from './answerPart';
import { useRedirect } from './openRedirect';

const SliceBlock = defineComponent({
  name: 'SliceBlock',
  props: answerPartProps,
  setup(props) {
    const redirect = useRedirect((text) => props.notify(text));
    return () => {
      const block = props.block;
      if (block.kind !== 'slice') return null;
      return (
        <>
          <button
            type="button"
            class="vf-slice"
            onClick={() => {
              redirect.run(block.redirect, '当前端暂不支持');
            }}
          >
            {block.label}
          </button>
          <AlertModal
            title={redirect.alertTitle.value}
            markdown={redirect.alertBody.value}
            close={redirect.closeAlert}
          />
        </>
      );
    };
  }
});

export default SliceBlock;
