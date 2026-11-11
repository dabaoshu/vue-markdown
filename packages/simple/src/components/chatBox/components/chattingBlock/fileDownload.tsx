/**
 * 底栏下载。打开本轮里的第一个文件。
 */
import { defineComponent, type PropType } from 'vue';
import type { ChatBlock } from '../../../../aichat/data/types';
import { openChatFile } from './fileCard';

const DOWNLOAD = 'M12 3v12M7.5 10.5L12 15l4.5-4.5M4 20h16';

const FileDownload = defineComponent({
  name: 'FileDownload',
  props: {
    blocks: {
      type: Array as PropType<ChatBlock[]>,
      required: true
    },
    notify: {
      type: Function as PropType<(text: string) => void>,
      required: true
    }
  },
  setup(props) {
    /**
     * 打开本轮里的第一个文件。没有文件时只提示。
     */
    const openFirstFile = (): void => {
      const block = props.blocks.find((item) => item.kind === 'file');
      if (!block || block.kind !== 'file') {
        props.notify('没有可下载的文件');
        return;
      }
      openChatFile(block.file, props.notify);
    };

    return () => (
      <button type="button" title="下载" onClick={openFirstFile}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={DOWNLOAD} />
        </svg>
      </button>
    );
  }
});

export default FileDownload;
