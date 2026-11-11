<template>
  <div class="echarts-demo">
    <h2 class="echarts-demo__title">多模态 echarts</h2>
    <p class="echarts-demo__desc">
      按多模态 Chat 协议解析 <code>type: echarts</code>。<code>content</code> 是
      <code>{"option": ...}</code> 的 JSON 字符串，流式传输时只拼接 content，收到 status 0 或 1 后再画图。
    </p>

    <div class="echarts-demo__actions">
      <button type="button" :class="{ 'is-active': mode === 'complete' }" @click="showComplete">
        完整包
      </button>
      <button type="button" :class="{ 'is-active': mode === 'response' }" @click="showResponse">
        非流式响应
      </button>
      <button type="button" :class="{ 'is-active': mode === 'stream' }" @click="playStream">
        播放分包
      </button>
      <button type="button" :class="{ 'is-active': mode === 'error' }" @click="showError">
        错误内容
      </button>
      <button type="button" @click="applyDraft">渲染编辑器内容</button>
    </div>

    <p class="echarts-demo__status">
      status {{ summary.status }} ·
      {{ summary.error ? `失败：${summary.error}` : summary.option ? '已解析出 option' : '尚未形成图表' }}
    </p>

    <div class="echarts-demo__layout">
      <EchartsCard :source="source" :height="380" />
      <label class="echarts-demo__editor">
        <span>原始数据</span>
        <textarea v-model="draft" spellcheck="false" />
      </label>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import type { EChartsOption } from 'echarts';
  import { computed, onBeforeUnmount, ref } from 'vue';
  import { EchartsCard, parseEchartsSource } from '@/components/chatBox/components/chattingBlock/parts/echartsCard';

  /** 文档示例里的折线数据。原文 option 被截断，这里补上了坐标轴，否则无法出图 */
  const stackedLineOption: EChartsOption = {
    title: { text: 'Stacked Line' },
    tooltip: { trigger: 'axis' },
    legend: { data: ['Email', 'Union Ads', 'Video Ads', 'Direct', 'Search Engine'] },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    toolbox: { feature: { saveAsImage: {} } },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    },
    yAxis: { type: 'value' },
    series: [
      {
        name: 'Email',
        type: 'line',
        stack: 'Total',
        data: [120, 132, 101, 134, 90, 230, 210]
      }
    ]
  };

  /**
   * 单张图的完整流式包，status 0。
   *
   * @returns 协议里的一包数据
   */
  function buildCompletePacket() {
    return {
      chatUuid: '859f429496542ca2d857d0f3e394b7c3',
      finishReason: '',
      status: 0,
      result: JSON.stringify({
        type: 'echarts',
        content: JSON.stringify({ option: stackedLineOption })
      })
    };
  }

  /**
   * 非流式响应。result 是模态数组的 JSON 字符串，中间夹一条文本。
   *
   * @returns 带 code / bo 的响应体
   */
  function buildJsonResponse() {
    return {
      code: {
        code: '0000',
        msgId: 'RetCode.Success',
        msg: '操作成功'
      },
      bo: {
        chatUuid: '12345879',
        result: JSON.stringify([
          { type: 'text', content: '下面是趋势图', status: 0 },
          {
            type: 'echarts',
            content: JSON.stringify({ option: stackedLineOption })
          }
        ])
      },
      other: {}
    };
  }

  /**
   * 把 content 切成三包。第一包不展示，第二包传输中，第三包结束。
   *
   * @returns 按到达顺序排列的流式包
   */
  function buildSplitPackets() {
    const content = JSON.stringify({ option: stackedLineOption });
    const cut1 = Math.floor(content.length / 3);
    const cut2 = Math.floor((content.length * 2) / 3);
    const parts = [content.slice(0, cut1), content.slice(cut1, cut2), content.slice(cut2)];

    return parts.map((part, index) => ({
      chatUuid: '859f429496542ca2d857d0f3e394b7c3',
      finishReason: '',
      status: index === parts.length - 1 ? 1 : index === 1 ? 3 : 2,
      result: JSON.stringify({
        type: 'echarts',
        content: part
      })
    }));
  }

  const mode = ref<'complete' | 'response' | 'stream' | 'error' | 'draft'>('complete');
  const source = ref<unknown>(buildCompletePacket());
  const draft = ref(JSON.stringify(source.value, null, 2));
  let streamTimer = 0;

  const summary = computed(() => parseEchartsSource(source.value));

  /**
   * 停掉分包播放，避免切换示例后定时器继续改数据。
   *
   * @returns 无
   */
  function stopStream(): void {
    window.clearInterval(streamTimer);
    streamTimer = 0;
  }

  /**
   * 把当前示例写进编辑器，方便对照协议原文。
   *
   * @param value 要展示的数据
   * @returns 无
   */
  function syncDraft(value: unknown): void {
    draft.value = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  }

  /**
   * 展示 status 为 0 的完整包。
   *
   * @returns 无
   */
  function showComplete(): void {
    stopStream();
    mode.value = 'complete';
    const packet = buildCompletePacket();
    source.value = packet;
    syncDraft(packet);
  }

  /**
   * 展示非流式 bo.result。
   *
   * @returns 无
   */
  function showResponse(): void {
    stopStream();
    mode.value = 'response';
    const response = buildJsonResponse();
    source.value = response;
    syncDraft(response);
  }

  /**
   * 按 700ms 逐包追加，观察 status 2、3、1 的展示差异。
   *
   * @returns 无
   */
  function playStream(): void {
    stopStream();
    mode.value = 'stream';
    const packets = buildSplitPackets();
    let index = 1;
    const first = packets.slice(0, 1);
    source.value = first;
    syncDraft(first);

    streamTimer = window.setInterval(() => {
      index += 1;
      const next = packets.slice(0, index);
      source.value = next;
      syncDraft(next);
      if (index >= packets.length) {
        stopStream();
      }
    }, 700);
  }

  /**
   * content 被截断，终态应给出解析失败而不是空白。
   *
   * @returns 无
   */
  function showError(): void {
    stopStream();
    mode.value = 'error';
    const broken = {
      type: 'echarts',
      content: '{"option":{"title":'
    };
    source.value = broken;
    syncDraft(broken);
  }

  /**
   * 用编辑器里的文本重新解析。文本可以是 JSON，也可以是多行 data: SSE。
   *
   * @returns 无
   */
  function applyDraft(): void {
    stopStream();
    mode.value = 'draft';
    source.value = draft.value;
  }

  onBeforeUnmount(() => {
    stopStream();
  });
</script>

<style scoped lang="scss">
  .echarts-demo {
    padding: 8px 0 32px;
  }

  .echarts-demo__title {
    margin: 0 0 8px;
    font-size: 20px;
    font-weight: 600;
    color: #0f172a;
  }

  .echarts-demo__desc {
    margin: 0 0 16px;
    color: #64748b;
    font-size: 14px;
    line-height: 1.6;

    code {
      padding: 1px 4px;
      border-radius: 4px;
      background: #f1f5f9;
      color: #0f172a;
    }
  }

  .echarts-demo__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 12px;

    button {
      height: 34px;
      padding: 0 12px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #fff;
      color: #334155;
      font-size: 13px;
      cursor: pointer;
    }

    button.is-active {
      border-color: #2563eb;
      background: #eff6ff;
      color: #1d4ed8;
    }
  }

  .echarts-demo__status {
    margin: 0 0 12px;
    color: #475569;
    font-size: 13px;
  }

  .echarts-demo__layout {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(280px, 0.9fr);
    gap: 16px;
    align-items: stretch;
  }

  .echarts-demo__editor {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-height: 380px;
    color: #334155;
    font-size: 13px;

    textarea {
      flex: 1;
      min-height: 340px;
      padding: 12px;
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      resize: vertical;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12px;
      line-height: 1.5;
      color: #0f172a;
    }
  }

  @media (max-width: 800px) {
    .echarts-demo__layout {
      grid-template-columns: 1fr;
    }
  }
</style>
