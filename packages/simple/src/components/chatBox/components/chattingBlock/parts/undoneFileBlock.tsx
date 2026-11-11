/**
 * 未完成文件。有轮询地址时每 3 秒拉一次进度。
 */
import { defineComponent, onUnmounted, ref } from 'vue';
import { answerPartProps } from './answerPart';

const HOUR = 60 * 60 * 1000;

const UndoneFileBlock = defineComponent({
  name: 'UndoneFileBlock',
  props: answerPartProps,
  setup(props) {
    const progress = ref<number | null>(null);
    let timer = 0;

    /**
     * 从轮询结果里取百分比。
     * @param value 接口 JSON
     */
    const readProgress = (value: unknown): number | null => {
      if (!value || typeof value !== 'object') return null;
      const row = value as Record<string, unknown>;
      const raw = row.percent ?? row.progress ?? row.data;
      if (typeof raw === 'number') return raw;
      if (raw && typeof raw === 'object') {
        const nested = raw as Record<string, unknown>;
        if (typeof nested.percent === 'number') return nested.percent;
        if (typeof nested.progress === 'number') return nested.progress;
      }
      return null;
    };

    onUnmounted(() => {
      if (timer) window.clearInterval(timer);
    });

    return () => {
      const block = props.block;
      if (block.kind !== 'undoneFile') return null;
      if (progress.value == null) progress.value = block.progress;
      if (!timer && block.pollUrl) {
        const pollUrl = block.pollUrl;
        timer = window.setInterval(() => {
          void fetch(pollUrl)
            .then((response) => response.json())
            .then((data: unknown) => {
              const next = readProgress(data);
              if (next != null) progress.value = next;
            })
            .catch((error: unknown) => {
              console.error('[UndoneFile] 进度拉取失败', error);
            });
        }, 3000);
      }
      const failed =
        block.createdAt != null && Date.now() - block.createdAt > HOUR;
      const label = failed
        ? '翻译失败'
        : progress.value != null
          ? `处理中 ${progress.value}%`
          : '处理中';
      return (
        <div class="vf-file">
          <span class="vf-file-ico">W</span>
          <span class="vf-file-name">{block.fileName}</span>
          <span class="vf-file-state">{label}</span>
        </div>
      );
    };
  }
});

export default UndoneFileBlock;
