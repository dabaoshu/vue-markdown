/**
 * 完成后的回答：正文、文件卡片、底栏和预览。
 */
import { defineComponent, onUnmounted, ref, type PropType } from 'vue';
import VueMarkdown from '../../../markdown';
import type { ChatBlock, FilePayload } from '../../../../aichat/data/types';

const DOWNLOAD = 'M12 3v12M7.5 10.5L12 15l4.5-4.5M4 20h16';
const SEARCH = 'M15.5 15.5L21 21';

const ProcessBlock = defineComponent({
  name: 'ProcessBlock',
  props: {
    blocks: {
      type: Array as PropType<ChatBlock[]>,
      required: true
    },
    elapsed: {
      type: String,
      required: true
    }
  },
  setup(props) {
    const toast = ref('');
    const previewFile = ref<FilePayload | null>(null);
    const voted = ref('');
    let toastTimer = 0;

    /**
     * 打开文件地址。没有地址时只提示。
     * @param file 文件卡片
     */
    const openFile = (file: FilePayload): void => {
      if (!file.downloadUrl) {
        showToast('没有可下载的地址');
        return;
      }
      window.open(file.downloadUrl, '_blank', 'noopener');
    };

    /**
     * 底栏下载打开本轮里的第一个文件。
     */
    const openFirstFile = (): void => {
      const block = props.blocks.find((item) => item.kind === 'file');
      if (!block || block.kind !== 'file') {
        showToast('没有可下载的文件');
        return;
      }
      openFile(block.file);
    };

    /**
     * 短时提示。
     * @param text 提示文案
     */
    const showToast = (text: string): void => {
      toast.value = text;
      if (toastTimer) window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => {
        toast.value = '';
      }, 2200);
    };

    onUnmounted(() => {
      if (toastTimer) window.clearTimeout(toastTimer);
    });

    return () => (
      <>
        <div class="vf-secs">
          {props.blocks.map((block, index) => {
            switch (block.kind) {
              case 'text':
                return (
                  <div class="vf-markdown" key={index}>
                    <VueMarkdown source={block.content} />
                  </div>
                );
              case 'file':
                return (
                  <div class="vf-file" key={block.file.fileKey || index}>
                    <span class="vf-file-ico">W</span>
                    <span class="vf-file-name">{block.file.fileName}</span>
                    <button
                      class="vf-file-op"
                      type="button"
                      title="下载"
                      onClick={() => {
                        openFile(block.file);
                      }}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d={DOWNLOAD} />
                      </svg>
                    </button>
                    <button
                      class="vf-file-op"
                      type="button"
                      title="预览"
                      onClick={() => {
                        previewFile.value = block.file;
                      }}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <circle cx="10.5" cy="10.5" r="6.5" />
                        <path d={SEARCH} />
                      </svg>
                    </button>
                  </div>
                );
              case 'fold':
              case 'recommend':
              case 'confirmation':
                return null;
              default: {
                const unknown: never = block;
                return unknown;
              }
            }
          })}
          <div class="vf-foot">
            <button
              type="button"
              title="下载"
              onClick={() => {
                openFirstFile();
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={DOWNLOAD} />
              </svg>
            </button>
            <button
              type="button"
              class={voted.value === 'up' ? 'vf-voted' : ''}
              title="有帮助"
              onClick={() => {
                voted.value = 'up';
                showToast('感谢反馈，已记录「有帮助」');
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M7 10v10H4V10h3zM7 10l4-7 1.2.7c.6.4.9 1.1.8 1.8L12.5 9H19a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7" />
              </svg>
            </button>
            <button
              type="button"
              class={voted.value === 'down' ? 'vf-voted' : ''}
              title="没帮助"
              onClick={() => {
                voted.value = 'down';
                showToast('感谢反馈，已记录「没帮助」');
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M7 14V4H4v10h3zM7 14l4 7 1.2-.7c.6-.4.9-1.1.8-1.8L12.5 15H19a2 2 0 0 0 2-2.3l-1.2-7A2 2 0 0 0 17.8 4H7" />
              </svg>
            </button>
            <span class="vf-timechip">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
              <span>{props.elapsed}</span>
            </span>
          </div>
        </div>
        {toast.value ? <div class="vf-toast">{toast.value}</div> : null}
        {previewFile.value ? (
          <div
            class="vf-mask"
            onClick={() => {
              previewFile.value = null;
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
                  previewFile.value = null;
                }}
              >
                ×
              </button>
              <h3>{previewFile.value.fileName}</h3>
              <p class="vf-modal-sub">{previewFile.value.security || '文件'}</p>
            </div>
          </div>
        ) : null}
      </>
    );
  }
});

export default ProcessBlock;
