<template>
  <div class="message-demo">
    <header class="message-demo__header">
      <div>
        <h1>消息片段</h1>
        <p>左边是事件，中间按片段树渲染，右边是结构大纲。</p>
      </div>
      <div class="message-demo__actions">
        <button v-for="item in datasets" :key="item.id" type="button" :class="{ 'is-active': item.id === datasetId }"
          @click="selectDataset(item.id)">
          {{ datasetButtonLabel(item) }}
        </button>
        <button type="button" :disabled="cursor === 0" @click="step(-1)">上一步</button>
        <button type="button" :disabled="cursor >= total" @click="step(1)">下一步</button>
        <button type="button" @click="replayTo(6)">第6步</button>
        <button type="button" @click="togglePlay">{{ playing ? '暂停' : '播放' }}</button>
        <button type="button" :disabled="cursor >= total" @click="jumpToEnd">看结果</button>
        <button type="button" @click="reset">重置</button>
      </div>
    </header>
    <p class="message-demo__stats">{{ statsLine }}</p>

    <div class="message-demo__grid">
      <section class="panel">
        <h2>事件 {{ cursor }}/{{ total }}</h2>
        <ol ref="eventList">
          <li v-for="(event, index) in events" :key="`${datasetId}-${index}`" :class="{
            'is-done': index < cursor,
            'is-next': index === cursor,
            'is-rejected': isRejected(event)
          }">
            {{ labelOf(event) }}
          </li>
        </ol>
      </section>

      <section class="panel panel--render">
        <h2>渲染</h2>
        <div class="bubble">
          <p v-if="draft.parts.length === 0" class="empty">还没有片段</p>
          <PartList v-else :parts="draft.parts" />
        </div>
        <ul v-if="draft.issues.length" class="issues">
          <li v-for="(issue, index) in draft.issues" :key="index">
            {{ issue.message }}
          </li>
        </ul>
      </section>

      <section class="panel">
        <h2>草稿</h2>
        <p class="stack">写入点：{{ stackLabel }}</p>
        <label class="full-json">
          <input v-model="showFullJson" type="checkbox" />
          展开全文
        </label>
        <pre>{{ treeText }}</pre>
      </section>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import {
  createMessageDraft,
  reduceMessage,
  reduceMessages,
  type MessageDraft,
  type MessageEvent
} from '@nnnb/markdown';
import PartList from './PartList.vue';
import {
  DEMO_DATASETS,
  draftOutline,
  draftStats,
  eventLabel,
  getDataset,
  type DemoDatasetId
} from './demoEvents';

const datasets = DEMO_DATASETS;
const datasetId = ref<DemoDatasetId>('short');
const cursor = ref(0);
const draft = ref<MessageDraft>(createMessageDraft());
const reduceMs = ref(0);
const showFullJson = ref(false);
const playing = ref(false);
const eventList = ref<HTMLOListElement | null>(null);
let timer = 0;

const dataset = computed(() => getDataset(datasetId.value));
const events = computed(() => dataset.value.events);
const total = computed(() => events.value.length);

const treeText = computed(() => {
  if (!showFullJson.value) {
    return draftOutline(draft.value);
  }
  const inputChars = draftStats(draft.value).toolInputChars;
  if (inputChars > 200_000) {
    return `参数约 ${formatChars(inputChars)}，展开全文会把整段再画进页面。\n\n${draftOutline(draft.value)}`;
  }
  return JSON.stringify(draft.value.parts, null, 2);
});

const stackLabel = computed(() =>
  draft.value.stack.length ? draft.value.stack.join(' / ') : '根'
);

const statsLine = computed(() => {
  const stats = draftStats(draft.value);
  const chars = dataset.value.chars;
  return `${dataset.value.label} 载荷约 ${formatChars(chars)} · 节点 ${stats.nodes} · 工具 ${stats.tools} · 正文 ${formatChars(stats.markdownChars)} · 参数 ${formatChars(stats.toolInputChars)} · 归约 ${reduceMs.value.toFixed(1)} ms`;
});

/**
 * 前进或后退若干步。前进只归约新增事件，后退从空草稿重放。
 *
 * @param delta 步数，负数表示后退
 */
function step(delta: number): void {
  console.log("draft.value", draft.value);

  const next = Math.max(0, Math.min(total.value, cursor.value + delta));
  if (next === cursor.value) {
    return;
  }
  if (next > cursor.value) {
    applyUntil(next);
  } else {
    replayTo(next);
  }
  if (next >= total.value) {
    stop();
  }
}

/**
 * 一次归约到最后一条。
 */
function jumpToEnd(): void {
  stop();
  applyUntil(total.value);
  console.log(draft.value);
  console.log("draft", draft.value)
}

/**
 * 换一套数据并清空草稿。
 *
 * @param id 目标数据集
 */
function selectDataset(id: DemoDatasetId): void {
  if (id === datasetId.value) {
    return;
  }
  stop();
  datasetId.value = id;
  showFullJson.value = false;
  replayTo(0);
}

/**
 * 从当前光标归约到目标步。
 *
 * @param target 目标事件数
 */
function applyUntil(target: number): void {
  const list = events.value;
  const started = performance.now();
  let next = draft.value;
  for (let index = cursor.value; index < target; index += 1) {
    next = reduceMessage(next, list[index]);
  }
  reduceMs.value = performance.now() - started;
  draft.value = next;
  cursor.value = target;
}

/**
 * 从空草稿重放到目标步。
 *
 * @param target 目标事件数
 */
function replayTo(target: number): void {
  const started = performance.now();
  draft.value = reduceMessages(events.value.slice(0, target));
  console.log("draft.value", draft.value);
  
  reduceMs.value = performance.now() - started;
  cursor.value = target;
}

/**
 * 开始或暂停自动播放。大数据用更短的间隔。
 */
function togglePlay(): void {
  if (playing.value) {
    stop();
    return;
  }
  if (cursor.value >= total.value) {
    replayTo(0);
  }
  playing.value = true;
    const interval = datasetId.value === 'large' || datasetId.value === 'long' ? 40 : 700;
  timer = window.setInterval(() => {
    if (cursor.value >= total.value) {
      stop();
      return;
    }
    applyUntil(cursor.value + 1);
  }, interval);
}

/**
 * 把字符数收成便于扫读的单位。
 *
 * @param value 字符数
 * @returns 如 12.4k
 */
/**
 * 数据集按钮上的体量。长任务按目标大小标注，另外两套按事件数。
 *
 * @param item 数据集
 * @returns 按钮文案
 */
function datasetButtonLabel(item: (typeof datasets)[number]): string {
  if (item.id === 'long') {
    return `${item.label} · 1.2m`;
  }
  return `${item.label} · ${item.events.length} 事件`;
}

function formatChars(value: number): string {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(2)}m`;
  }
  if (value < 1000) {
    return `${value}`;
  }
  return `${(value / 1000).toFixed(1)}k`;
}

/**
 * 停掉播放定时器。
 */
function stop(): void {
  playing.value = false;
  if (timer) {
    window.clearInterval(timer);
    timer = 0;
  }
}

/**
 * 回到第 0 步。
 */
function reset(): void {
  stop();
  replayTo(0);
}

/**
 * 事件列表上的一行文案。
 *
 * @param event 当前行
 * @returns 短标签
 */
function labelOf(event: MessageEvent): string {
  return eventLabel(event);
}

/**
 * 这条事件有没有被归约器拒绝。比对的是事件对象本身。
 *
 * @param event 列表里的一条
 * @returns 是否在 issues 里
 */
function isRejected(event: MessageEvent): boolean {
  return draft.value.issues.some((issue) => issue.event === event);
}

watch(cursor, async () => {
  await nextTick();
  const list = eventList.value;
  if (!list) {
    return;
  }
  const item = list.children.item(Math.min(cursor.value, list.children.length - 1));
  if (item instanceof HTMLElement) {
    item.scrollIntoView({ block: 'nearest' });
  }
});

onBeforeUnmount(stop);
</script>

<style scoped lang="scss">
.message-demo {
  text-align: left;
}

.message-demo__header {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-end;
  margin-bottom: 16px;
}

h1 {
  margin: 0 0 4px;
  color: #0f172a;
  font-size: 22px;
  text-align: left;
}

.message-demo__header p,
.stack,
.empty,
.issues {
  margin: 0;
  color: #64748b;
  font-size: 13px;
}

.message-demo__stats {
  margin: 0 0 12px;
  color: #475569;
  font-size: 13px;
}

.message-demo__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

button.is-active {
  border-color: #bfdbfe;
  background: #eff6ff;
  color: #1d4ed8;
}

button {
  height: 32px;
  padding: 0 12px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #fff;
  color: #0f172a;
  cursor: pointer;
}

button:disabled {
  color: #94a3b8;
  cursor: not-allowed;
}

.message-demo__grid {
  display: grid;
  grid-template-columns: minmax(220px, 0.8fr) minmax(280px, 1.1fr) minmax(240px, 0.9fr);
  gap: 12px;
  align-items: start;
}

.panel {
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  background: #fff;
  padding: 12px;
  min-width: 0;
}

h2 {
  margin: 0 0 10px;
  color: #334155;
  font-size: 13px;
  font-weight: 600;
}

ol {
  margin: 0;
  max-height: 70vh;
  overflow: auto;
  padding-left: 18px;
  color: #94a3b8;
  font-size: 12px;
  line-height: 1.7;
}

li.is-done {
  color: #0f172a;
}

li.is-next {
  color: #1d4ed8;
}

li.is-rejected {
  color: #b91c1c;
}

.panel--render {
  background: #f8fafc;
}

.bubble {
  max-height: 70vh;
  overflow: auto;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  background: #fff;
  padding: 14px;
}

.full-json {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
  color: #475569;
  font-size: 12px;
}

.issues {
  margin: 8px 0 0;
  padding-left: 18px;
  color: #b91c1c;
  font-size: 13px;
  line-height: 1.6;
}

.stack {
  margin-bottom: 8px;
  color: #1d4ed8;
}

pre {
  margin: 0;
  max-height: 640px;
  overflow: auto;
  color: #334155;
  font-family: Consolas, Monaco, monospace;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-all;
}

@media (max-width: 960px) {

  .message-demo__header,
  .message-demo__grid {
    display: block;
  }

  .message-demo__actions,
  .panel {
    margin-top: 12px;
  }
}
</style>
