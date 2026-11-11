/**
 * 文件预览层。点遮罩或关闭按钮收起。
 */
import { defineComponent, type PropType } from 'vue';
import type { FilePayload } from '../../../../aichat/data/types';

const FilePreview = defineComponent({
  name: 'FilePreview',
  props: {
    file: {
      type: Object as PropType<FilePayload>,
      required: true
    },
    close: {
      type: Function as PropType<() => void>,
      required: true
    }
  },
  setup(props) {
    return () => (
      <div class="vf-mask" onClick={props.close}>
        <div
          class="vf-modal"
          onClick={(event) => {
            event.stopPropagation();
          }}
        >
          <button type="button" class="vf-modal-close" onClick={props.close}>
            ×
          </button>
          <h3>{props.file.fileName}</h3>
          <p class="vf-modal-sub">{props.file.security || '文件'}</p>
        </div>
      </div>
    );
  }
});

export default FilePreview;
