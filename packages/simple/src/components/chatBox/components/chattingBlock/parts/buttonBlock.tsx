/**
 * 操作按钮。悬浮按钮单独放在回答区右下。
 */
import { defineComponent } from 'vue';
import type { ButtonItem } from '../../../../../aichat/data/types';
import AlertModal from './alertModal';
import { answerPartProps } from './answerPart';
import { useRedirect } from './openRedirect';

const ButtonBlock = defineComponent({
  name: 'ButtonBlock',
  props: answerPartProps,
  setup(props) {
    const redirect = useRedirect((text) => props.notify(text));

    /**
     * 渲染一颗按钮。
     * @param item 按钮数据
     * @param index 序号
     */
    const renderButton = (item: ButtonItem, index: number) => (
      <button
        type="button"
        class="vf-op"
        key={`${item.name}-${index}`}
        onClick={() => {
          redirect.run(item.redirect, item.tips);
        }}
      >
        {item.icon ? <img src={item.icon} alt="" /> : null}
        <span>{item.name}</span>
      </button>
    );

    return () => {
      const block = props.block;
      if (block.kind !== 'button') return null;
      const docked = block.items.filter((item) => !item.floating);
      const floating = block.items.filter((item) => item.floating);
      return (
        <>
          {docked.length > 0 ? <div class="vf-ops">{docked.map(renderButton)}</div> : null}
          {floating.length > 0 ? (
            <div class="vf-ops vf-ops-float">{floating.map(renderButton)}</div>
          ) : null}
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

export default ButtonBlock;
