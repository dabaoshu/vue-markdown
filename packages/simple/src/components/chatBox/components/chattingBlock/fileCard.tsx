/**
 * 回答里的文件卡片。下载和预览都在这里完成。
 */
import { defineComponent, ref } from 'vue';
import type { FilePayload } from '../../../../aichat/data/types';
import { answerPartProps } from './parts/answerPart';
import FilePreview from './filePreview';

const DOWNLOAD = 'M12 3v12M7.5 10.5L12 15l4.5-4.5M4 20h16';
const SEARCH = 'M15.5 15.5L21 21';

/**
 * 打开文件地址。没有地址时只提示。
 * @param file 文件卡片
 * @param notify 提示回调
 */
export function openChatFile(
  file: FilePayload,
  notify: (text: string) => void
): void {
  if (!file.downloadUrl) {
    notify('没有可下载的地址');
    return;
  }
  window.open(file.downloadUrl, '_blank', 'noopener');
}

const FileCard = defineComponent({
  name: 'FileCard',
  props: answerPartProps,
  setup(props) {
    const previewing = ref(false);

    return () => {
      const block = props.block;
      if (block.kind !== 'file') return null;
      const file = block.file;

      /**
       * 下载这一张卡片对应的文件。
       */
      const openFile = (): void => {
        openChatFile(file, props.notify);
      };

      return (
      <>
        <div class="vf-file">
          <span class="vf-file-ico">W</span>
          <span class="vf-file-name">{file.fileName}</span>
          <button class="vf-file-op" type="button" title="下载" onClick={openFile}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={DOWNLOAD} />
            </svg>
          </button>
          <button
            class="vf-file-op"
            type="button"
            title="预览"
            onClick={() => {
              previewing.value = true;
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d={SEARCH} />
            </svg>
          </button>
        </div>
        {previewing.value ? (
          <FilePreview
            file={file}
            close={() => {
              previewing.value = false;
            }}
          />
        ) : null}
      </>
      );
    };
  }
});

export default FileCard;
