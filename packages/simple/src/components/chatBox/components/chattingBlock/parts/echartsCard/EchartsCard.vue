<template>
  <div
    v-if="parsed.visible"
    class="echarts-card"
    :style="chartOption ? rootStyle : undefined"
    :data-status="parsed.status"
    :data-ready="chartOption ? '1' : '0'"
  >
    <VChart
      v-if="chartOption"
      class="echarts-card__canvas"
      :option="chartOption"
      :theme="theme"
      :update-options="updateOptions"
      autoresize
    />
    <p
      v-if="hint"
      class="echarts-card__hint"
      :class="{ 'is-error': hint.error, 'is-alone': !chartOption }"
      role="status"
    >
      {{ hint.text }}
    </p>
  </div>
</template>

<script lang="ts" setup>
  /**
   * 多模态接口里的 option 图表类型不固定。
   * 全量引入后，vue-echarts 不用再按折线、柱状等种类逐个注册。
   */
  import 'echarts';
  import type { EChartsOption } from 'echarts';
  import VChart from 'vue-echarts';
  import { computed, ref, watch } from 'vue';
  import { parseEchartsSource, type ParsedEcharts } from './parseEcharts';

  const props = withDefaults(
    defineProps<{
      /**
       * 多模态 echarts 数据。
       * 可以是 result 字符串、SSE 文本、流式包、非流式 bo，或已经取出的 option。
       */
      source: unknown;
      /** 图表区域高度。数字按像素计算 */
      height?: number | string;
      /** 传给 vue-echarts 的主题名 */
      theme?: string;
    }>(),
    {
      height: 360
    }
  );

  const emit = defineEmits<{
    /** 解析出可渲染 option 时抛出 */
    parsed: [option: EChartsOption];
    /** 终态解析失败时抛出 */
    error: [message: string];
  }>();

  /** 每次都用完整 option 覆盖，避免上一张图的系列留在新图里 */
  const updateOptions = { notMerge: true };

  const parsed = ref<ParsedEcharts>(parseEchartsSource(props.source));

  const rootStyle = computed(() => ({
    height: typeof props.height === 'number' ? `${props.height}px` : props.height
  }));

  /**
   * vue-echarts 只接收普通对象。拷贝一份，避免图表库改写响应式数据。
   */
  const chartOption = computed(() => {
    const option = parsed.value.visible ? parsed.value.option : null;
    if (!option) {
      return null;
    }
    return toPlainOption(option);
  });

  /**
   * 还不能画图时的占位文案。status 为 2 时明确告诉调用方这包不展示。
   */
  const hint = computed(() => {
    const current = parsed.value;
    if (current.error) {
      return { text: current.error, error: true };
    }
    if (!current.visible) {
      return { text: '图表传输中，暂不展示', error: false };
    }
    if (!current.option) {
      return { text: '正在接收图表数据…', error: false };
    }
    return null;
  });

  /**
   * 拷贝成普通对象再交给 vue-echarts。
   *
   * @param option 解析得到的配置
   * @returns 可序列化时返回副本，否则返回原对象
   */
  function toPlainOption(option: object): EChartsOption {
    try {
      return JSON.parse(JSON.stringify(option)) as EChartsOption;
    } catch (error) {
      console.error('[EchartsCard] option 无法序列化，改为直接使用原对象', error);
      return option as EChartsOption;
    }
  }

  watch(
    () => props.source,
    source => {
      parsed.value = parseEchartsSource(source);
    },
    { deep: true }
  );

  watch(chartOption, option => {
    if (option) {
      emit('parsed', option);
    }
  });

  watch(
    () => parsed.value.error,
    message => {
      if (!message) {
        return;
      }
      console.error('[EchartsCard] 解析失败', message);
      emit('error', message);
    }
  );
</script>

<style scoped lang="scss">
  .echarts-card {
    position: relative;
    width: 100%;
    overflow: hidden;
    border: 1px solid #e6eaf0;
    border-radius: 14px;
    margin: 8px 0 12px;
    background: #fff;
  }

  .echarts-card__canvas {
    width: 100%;
    height: 100%;
  }

  .echarts-card__hint {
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

  .echarts-card__hint.is-alone {
    position: static;
    background: transparent;
  }

  .echarts-card__hint.is-error {
    color: #b91c1c;
  }
</style>
