/**
 * 单条溯源。点击整行走 redirect。
 */
import { defineComponent } from 'vue';
import AlertModal from './alertModal';
import { answerPartProps } from './answerPart';
import { useRedirect } from './openRedirect';

const SourceSliceBlock = defineComponent({
  name: 'SourceSliceBlock',
  props: answerPartProps,
  setup(props) {
    const redirect = useRedirect((text) => props.notify(text));
    return () => {
      const block = props.block;
      if (block.kind !== 'sourceSlice') return null;
      const item = block.item;
      return (
        <>
          <button
            type="button"
            class="vf-src"
            onClick={() => {
              redirect.run(block.redirect || item.redirect, '当前端暂不支持');
            }}
          >
            {item.sourceLogo ? <img src={item.sourceLogo} alt="" /> : null}
            <span>
              {item.sortNo ? `${item.sortNo}. ` : ''}
              {item.sourceName ? `${item.sourceName} · ` : ''}
              {item.title || item.summary}
            </span>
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

export default SourceSliceBlock;
