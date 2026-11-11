<template>
  <div
    v-if="parsed.visible"
    class="data-card"
    :style="parsed.url ? rootStyle : undefined"
    :data-status="parsed.status"
    :data-ready="parsed.url ? '1' : '0'"
  >
    <iframe
      v-if="parsed.url"
      ref="iframeRef"
      class="data-card__frame"
      :src="parsed.url"
      title="数据卡片"
      sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
      @load="sendData"
    />
    <p
      v-if="hint"
      class="data-card__hint"
      :class="{ 'is-error': hint.error, 'is-alone': !parsed.url }"
      role="status"
    >
      {{ hint.text }}
    </p>
  </div>
</template>

<script lang="ts" setup>
  import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
  import { parseDataCardSource, type ParsedDataCard } from './parseDataCard';

  /** 卡片页就绪后回给父页面，用来补发数据集 */
  const READY_TYPE = 'IGPT_DATA_CARD_READY';

  /** 父页面把 content.data 交给卡片页 */
  const DATA_TYPE = 'IGPT_DATA_CARD';

  const props = withDefaults(
    defineProps<{
      /**
       * 多模态 dataCard 数据。
       * 可以是 result 字符串、SSE 文本、流式包、非流式 bo，或 `{ url, data }`。
       */
      source: unknown;
      /** 卡片区域高度。数字按像素计算 */
      height?: number | string;
    }>(),
    {
      height: 360
    }
  );

  const emit = defineEmits<{
    /** 解析出可加载地址时抛出 */
    parsed: [payload: { url: string; data: unknown }];
    /** 终态解析失败时抛出 */
    error: [message: string];
  }>();

  const iframeRef = ref<HTMLIFrameElement | null>(null);
  const parsed = ref<ParsedDataCard>(parseDataCardSource(props.source));

  const rootStyle = computed(() => ({
    height: typeof props.height === 'number' ? `${props.height}px` : props.height
  }));

  /**
   * 还不能加载时的占位文案。status 为 2 时明确告诉调用方这包不展示。
   */
  const hint = computed(() => {
    const current = parsed.value;
    if (current.error) {
      return { text: current.error, error: true };
    }
    if (!current.visible) {
      return { text: '数据卡片传输中，暂不展示', error: false };
    }
    if (!current.url) {
      return { text: '正在接收数据卡片…', error: false };
    }
    return null;
  });

  /**
   * 计算 postMessage 的目标源。站内路径用当前页面的源。
   *
   * @param url 卡片地址
   * @returns 允许接收消息的 origin
   */
  function resolveTargetOrigin(url: string): string {
    if (url.startsWith('/') && !url.startsWith('//')) {
      return window.location.origin;
    }
    try {
      return new URL(url).origin;
    } catch (error) {
      console.error('[DataCard] 无法解析卡片地址，改为当前源', error);
      return window.location.origin;
    }
  }

  /**
   * postMessage 不能发送 Vue 响应式对象，先拷成普通数据。
   *
   * @param data content.data
   * @returns 可结构化克隆的值；无法序列化时返回空对象
   */
  function toPlainData(data: unknown): unknown {
    if (data == null) {
      return {};
    }
    try {
      return JSON.parse(JSON.stringify(data)) as unknown;
    } catch (error) {
      console.error('[DataCard] 数据集无法序列化', error);
      return {};
    }
  }

  /**
   * 把数据集发给卡片页。地址还没就绪时直接返回。
   *
   * @returns 无
   */
  function sendData(): void {
    const frame = iframeRef.value?.contentWindow;
    const current = parsed.value;
    if (!frame || !current.url) {
      return;
    }

    try {
      frame.postMessage(
        {
          type: DATA_TYPE,
          data: toPlainData(current.data)
        },
        resolveTargetOrigin(current.url)
      );
    } catch (error) {
      console.error('[DataCard] 数据集发送失败', error);
    }
  }

  /**
   * 卡片页挂载后会通知父页面。只接受当前 iframe 发来的就绪消息。
   *
   * @param event 窗口消息
   * @returns 无
   */
  function onWindowMessage(event: MessageEvent): void {
    const frame = iframeRef.value?.contentWindow;
    if (!frame || event.source !== frame) {
      return;
    }
    if (!isRecord(event.data) || event.data.type !== READY_TYPE) {
      return;
    }
    sendData();
  }

  /**
   * @param value 任意值
   * @returns 是否为普通对象
   */
  function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  watch(
    () => props.source,
    source => {
      parsed.value = parseDataCardSource(source);
    },
    { deep: true }
  );

  watch(
    () => [parsed.value.url, parsed.value.data] as const,
    ([url, data]) => {
      if (!url) {
        return;
      }
      sendData();
      emit('parsed', { url, data });
    }
  );

  watch(
    () => parsed.value.error,
    message => {
      if (!message) {
        return;
      }
      console.error('[DataCard] 解析失败', message);
      emit('error', message);
    }
  );

  onMounted(() => {
    window.addEventListener('message', onWindowMessage);
    if (parsed.value.url) {
      emit('parsed', { url: parsed.value.url, data: parsed.value.data });
    }
  });

  onBeforeUnmount(() => {
    window.removeEventListener('message', onWindowMessage);
  });
</script>

<style scoped lang="scss">
  .data-card {
    position: relative;
    width: 100%;
    overflow: hidden;
    border: 1px solid #e6eaf0;
    border-radius: 14px;
    margin: 8px 0 12px;
    background: #fff;
  }

  .data-card__frame {
    width: 100%;
    height: 100%;
    border: 0;
    background: #fff;
  }

  .data-card__hint {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 0;
    padding: 16px;
    color: #64748b;
    font-size: 14px;
    line-height: 1.6;
    text-align: center;
    background: rgba(255, 255, 255, 0.92);
  }

  .data-card__hint.is-alone {
    position: static;
    background: transparent;
  }

  .data-card__hint.is-error {
    color: #b91c1c;
  }
</style>
