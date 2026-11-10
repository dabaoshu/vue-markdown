<template>
  <div class="modality-page">
    <div class="modality-page__tabs" role="tablist" aria-label="模态类型">
      <button
        type="button"
        role="tab"
        :aria-selected="tab === 'echarts'"
        :class="{ 'is-active': tab === 'echarts' }"
        @click="selectTab('echarts')"
      >
        echarts
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="tab === 'dataCard'"
        :class="{ 'is-active': tab === 'dataCard' }"
        @click="selectTab('dataCard')"
      >
        dataCard
      </button>
    </div>

    <EchartsPanel v-if="tab === 'echarts'" />
    <DataCardPanel v-else-if="tab === 'dataCard'" />
  </div>
</template>

<script lang="ts" setup>
  import { ref } from 'vue';
  import DataCardPanel from './DataCardPanel.vue';
  import EchartsPanel from './EchartsPanel.vue';

  /** 同一地址下用 tab 区分的两种模态 */
  type ModalityTab = 'echarts' | 'dataCard';

  const tab = ref<ModalityTab>('echarts');

  /**
   * 切换当前展示的模态。未知值会在编译期被 never 拦住。
   *
   * @param next 目标 tab
   * @returns 无
   */
  function selectTab(next: ModalityTab): void {
    switch (next) {
      case 'echarts':
      case 'dataCard':
        tab.value = next;
        return;
      default: {
        const unexpected: never = next;
        console.error('[modality] 未知 tab', unexpected);
      }
    }
  }
</script>

<style scoped lang="scss">
  .modality-page__tabs {
    display: flex;
    gap: 8px;
    margin-bottom: 16px;
    padding-bottom: 12px;
    border-bottom: 1px solid #e2e8f0;
  }

  .modality-page__tabs button {
    height: 36px;
    padding: 0 16px;
    border: 1px solid transparent;
    border-radius: 999px;
    background: transparent;
    color: #475569;
    font-size: 14px;
    cursor: pointer;
  }

  .modality-page__tabs button.is-active {
    border-color: #bfdbfe;
    background: #eff6ff;
    color: #1d4ed8;
    font-weight: 600;
  }
</style>
