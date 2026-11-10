<template>
  <div class="part-list">
    <template v-for="part in parts" :key="part.id">
      <section
        v-if="part.kind === 'process' && part.container"
        class="process-box"
        :class="{ 'process-box--settled': part.phase === 'settled' }"
      >
        <header
          class="process"
          :class="{ 'process--settled': part.phase === 'settled' }"
        >
          <span class="process__dot" aria-hidden="true" />
          {{ part.text }}
        </header>
        <PartList v-if="part.children.length" :parts="part.children" />
      </section>

      <p
        v-else-if="part.kind === 'process'"
        class="process"
        :class="{ 'process--settled': part.phase === 'settled' }"
      >
        <span class="process__dot" aria-hidden="true" />
        {{ part.text }}
      </p>

      <div v-else-if="part.kind === 'markdown' && part.text" class="markdown">
        <VueMarkdown :source="part.text" />
      </div>

      <section v-else-if="part.kind === 'tool'" class="tool">
        <header class="tool__header">
          <span class="tool__name">{{ part.name }}</span>
          <span class="tool__phase" :data-phase="part.phase">{{
            phaseLabel(part.phase)
          }}</span>
        </header>
        <p v-if="part.input.length > previewLimit" class="tool__size">
          参数 {{ part.input.length }} 字，这里只显示头尾。
        </p>
        <pre v-if="part.input" class="tool__input">{{ inputPreview(part.input) }}</pre>
        <p v-if="part.error" class="tool__error">{{ part.error }}</p>
        <PartList v-if="part.children.length" :parts="part.children" />
      </section>

      <section v-else-if="part.kind === 'block'" class="block">
        <header class="block__type">{{ part.type }}</header>
        <div v-if="summaryOf(part.data)" class="summary">
          <strong>{{ summaryOf(part.data)?.title }}</strong>
          <span>{{ summaryOf(part.data)?.billId }}</span>
          <span>{{ summaryOf(part.data)?.status }}</span>
        </div>
        <pre v-else-if="part.data !== undefined" class="block__data">{{
          formatData(part.data)
        }}</pre>
        <PartList v-if="part.container && part.children.length" :parts="part.children" />
      </section>
    </template>
  </div>
</template>

<script lang="ts" setup>
  import type { Part, ToolPhase } from '@nnnb/markdown';
  import VueMarkdown from '../components/markdown';

  defineOptions({ name: 'PartList' });

  defineProps<{
    /** 同一层要按顺序画的片段 */
    parts: Part[];
  }>();

  /** 超过这个长度的工具参数不整段进页面 */
  const previewLimit = 4000;
  const previewEdge = 1200;

  interface SummaryData {
    title: string;
    billId: string;
    status: string;
  }

  /**
   * 长参数只留头尾，避免 1.2m 文本直接铺进 DOM。
   *
   * @param input 工具参数原文
   * @returns 可放进 pre 的文本
   */
  function inputPreview(input: string): string {
    if (input.length <= previewLimit) {
      return input;
    }
    const omitted = input.length - previewEdge * 2;
    return `${input.slice(0, previewEdge)}\n… 省略 ${omitted} 字 …\n${input.slice(-previewEdge)}`;
  }

  /**
   * 工具阶段的展示文案。
   *
   * @param phase 归约器里的阶段
   * @returns 中文短标签
   */
  function phaseLabel(phase: ToolPhase): string {
    switch (phase) {
      case 'pending':
        return '等待';
      case 'running':
        return '进行中';
      case 'succeeded':
        return '完成';
      case 'failed':
        return '失败';
      default: {
        const unexpected: never = phase;
        console.error('[message-parts demo] 未知工具阶段', unexpected);
        return '';
      }
    }
  }

  /**
   * 演示页只认识 summary 这一种 block 数据。
   *
   * @param data 宿主放进来的 data
   * @returns 摘要。形状不符时返回 null
   */
  function summaryOf(data: unknown): SummaryData | null {
    if (!data || typeof data !== 'object') {
      return null;
    }
    const record = data as Record<string, unknown>;
    if (
      typeof record.title !== 'string' ||
      typeof record.billId !== 'string' ||
      typeof record.status !== 'string'
    ) {
      return null;
    }
    return {
      title: record.title,
      billId: record.billId,
      status: record.status
    };
  }

  /**
   * 未识别的 block 数据按 JSON 展示。
   *
   * @param data 任意 data
   * @returns 给 pre 用的文本
   */
  function formatData(data: unknown): string {
    try {
      return JSON.stringify(data, null, 2);
    } catch (error) {
      console.error('[message-parts demo] block 数据无法序列化', error);
      return '';
    }
  }
</script>

<style scoped lang="scss">
  .part-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .process-box {
    border: 1px solid #dbeafe;
    border-radius: 10px;
    background: #f8fafc;
    padding: 10px 12px;
  }

  .process-box--settled {
    border-color: #e2e8f0;
    background: #fff;
  }

  .process-box .part-list {
    margin-top: 10px;
  }

  .process {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    color: #1d4ed8;
    font-size: 13px;
  }

  .process--settled {
    color: #64748b;
  }

  .process__dot {
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: currentColor;
  }

  .markdown :deep(p) {
    margin: 0;
  }

  .tool,
  .block {
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    background: #fff;
    padding: 10px 12px;
  }

  .tool__header,
  .block__type,
  .summary {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .tool__name,
  .block__type {
    color: #0f172a;
    font-size: 13px;
    font-weight: 600;
  }

  .tool__phase {
    padding: 1px 8px;
    border-radius: 999px;
    background: #f1f5f9;
    color: #475569;
    font-size: 12px;
  }

  .tool__phase[data-phase='running'] {
    background: #dbeafe;
    color: #1d4ed8;
  }

  .tool__phase[data-phase='succeeded'] {
    background: #dcfce7;
    color: #15803d;
  }

  .tool__phase[data-phase='failed'] {
    background: #fee2e2;
    color: #b91c1c;
  }

  .tool__input,
  .block__data {
    margin: 8px 0 0;
    max-height: 96px;
    overflow: auto;
    padding: 8px;
    border-radius: 6px;
    background: #f8fafc;
    color: #334155;
    font-family: Consolas, Monaco, monospace;
    font-size: 12px;
    white-space: pre-wrap;
    word-break: break-all;
  }

  .tool__size {
    margin: 8px 0 0;
    color: #64748b;
    font-size: 12px;
  }

  .tool__error {
    margin: 8px 0 0;
    color: #b91c1c;
    font-size: 13px;
  }

  .tool .part-list,
  .block .part-list {
    margin-top: 10px;
  }

  .summary {
    margin-top: 8px;
    color: #334155;
    font-size: 13px;
  }

  .summary span {
    color: #64748b;
  }
</style>
