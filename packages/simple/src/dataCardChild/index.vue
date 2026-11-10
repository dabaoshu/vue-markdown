<template>
  <section class="dataset-card">
    <p v-if="!ready" class="dataset-card__wait">等待数据集…</p>
    <template v-else>
      <header class="dataset-card__header">
        <h1>{{ title }}</h1>
        <p v-if="unit">单位：{{ unit }}</p>
      </header>
      <p v-if="items.length === 0" class="dataset-card__empty">暂无数据</p>
      <ul v-else class="dataset-card__list">
        <li v-for="item in items" :key="item.name">
          <span class="dataset-card__name">{{ item.name }}</span>
          <span class="dataset-card__track" aria-hidden="true">
            <i :style="{ width: item.percent }" />
          </span>
          <span class="dataset-card__value">{{ item.value }}</span>
        </li>
      </ul>
    </template>
  </section>
</template>

<script lang="ts" setup>
  import { onBeforeUnmount, onMounted, ref } from 'vue';

  /** 和 DataCard 约定的数据集消息 */
  const DATA_TYPE = 'IGPT_DATA_CARD';

  /** 通知父页面可以开始下发 data */
  const READY_TYPE = 'IGPT_DATA_CARD_READY';

  interface DatasetItem {
    name: string;
    value: string;
    percent: string;
  }

  const ready = ref(false);
  const title = ref('数据卡片');
  const unit = ref('');
  const items = ref<DatasetItem[]>([]);

  /**
   * 把父页面发来的 data 画成列表。没有 items 时显示空状态。
   *
   * @param data content.data
   * @returns 无
   */
  function applyData(data: unknown): void {
    ready.value = true;
    const record = isRecord(data) ? data : {};
    title.value = typeof record.title === 'string' && record.title ? record.title : '数据卡片';
    unit.value = typeof record.unit === 'string' ? record.unit : '';
    items.value = readItems(record.items);
  }

  /**
   * @param value 任意值
   * @returns 可展示的条目。非法项会被丢掉
   */
  function readItems(value: unknown): DatasetItem[] {
    if (!Array.isArray(value)) {
      return [];
    }

    const rows = value.flatMap(item => {
      if (!isRecord(item) || typeof item.name !== 'string') {
        return [];
      }
      const numeric = typeof item.value === 'number' ? item.value : Number(item.value);
      if (!Number.isFinite(numeric)) {
        return [];
      }
      return [{ name: item.name, value: String(item.value), numeric }];
    });

    const max = rows.reduce((peak, row) => Math.max(peak, row.numeric), 0);
    return rows.map(row => ({
      name: row.name,
      value: row.value,
      percent: max > 0 ? `${Math.round((row.numeric / max) * 100)}%` : '0%'
    }));
  }

  /**
   * 只接收父页面发来的数据集。
   *
   * @param event 窗口消息
   * @returns 无
   */
  function onMessage(event: MessageEvent): void {
    if (event.origin !== window.location.origin || event.source !== window.parent) {
      return;
    }
    if (!isRecord(event.data) || event.data.type !== DATA_TYPE) {
      return;
    }
    applyData(event.data.data);
  }

  /**
   * @param value 任意值
   * @returns 是否为普通对象
   */
  function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  onMounted(() => {
    window.addEventListener('message', onMessage);
    window.parent.postMessage({ type: READY_TYPE }, window.location.origin);
  });

  onBeforeUnmount(() => {
    window.removeEventListener('message', onMessage);
  });
</script>

<style scoped lang="scss">
  .dataset-card {
    box-sizing: border-box;
    min-height: 100%;
    padding: 20px 24px;
    color: #0f172a;
    background: #fff;
    font-family: 'Segoe UI', 'PingFang SC', sans-serif;
  }

  .dataset-card__wait,
  .dataset-card__empty {
    margin: 48px 0 0;
    color: #64748b;
    text-align: center;
  }

  .dataset-card__header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 16px;

    h1 {
      margin: 0;
      color: #0f172a;
      font-size: 18px;
      font-weight: 600;
      text-align: left;
    }

    p {
      margin: 0;
      color: #64748b;
      font-size: 13px;
    }
  }

  .dataset-card__list {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .dataset-card__list li {
    display: grid;
    grid-template-columns: 72px minmax(0, 1fr) 48px;
    gap: 10px;
    align-items: center;
  }

  .dataset-card__name,
  .dataset-card__value {
    font-size: 13px;
  }

  .dataset-card__value {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .dataset-card__track {
    height: 8px;
    overflow: hidden;
    border-radius: 999px;
    background: #e2e8f0;

    i {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: #2563eb;
    }
  }
</style>
