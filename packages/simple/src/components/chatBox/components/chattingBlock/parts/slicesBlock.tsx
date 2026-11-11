/**
 * 溯源集合。入口打开列表，列表项再走各自的 redirect。
 */
import { defineComponent, ref } from 'vue';
import type { SourceItem } from '../../../../../aichat/data/types';
import AlertModal from './alertModal';
import { answerPartProps } from './answerPart';
import { useRedirect } from './openRedirect';

const SlicesBlock = defineComponent({
  name: 'SlicesBlock',
  props: answerPartProps,
  setup(props) {
    const open = ref(false);
    const redirect = useRedirect((text) => props.notify(text));

    /**
     * 打开一条资料。
     * @param item 资料
     */
    const openItem = (item: SourceItem): void => {
      redirect.run(item.redirect, '当前端暂不支持');
    };

    return () => {
      const block = props.block;
      if (block.kind !== 'slices') return null;
      return (
        <>
          <button
            type="button"
            class="vf-src vf-src-first"
            onClick={() => {
              open.value = true;
            }}
          >
            {block.title}
          </button>
          {open.value ? (
            <div
              class="vf-mask"
              onClick={() => {
                open.value = false;
              }}
            >
              <div
                class="vf-modal"
                onClick={(event) => {
                  event.stopPropagation();
                }}
              >
                <button
                  type="button"
                  class="vf-modal-close"
                  onClick={() => {
                    open.value = false;
                  }}
                >
                  ×
                </button>
                <h3>{block.alertTitle || block.title}</h3>
                <div class="vf-source-list">
                  {block.items.map((item, index) => (
                    <button
                      type="button"
                      class="vf-src"
                      key={`${item.sortNo}-${index}`}
                      onClick={() => {
                        openItem(item);
                      }}
                    >
                      {item.sourceLogo ? <img src={item.sourceLogo} alt="" /> : null}
                      <span>
                        {item.sortNo ? `${item.sortNo}. ` : ''}
                        {item.title || item.summary}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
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

export default SlicesBlock;
