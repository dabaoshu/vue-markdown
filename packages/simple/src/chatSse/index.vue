<template>
  <div class="chat-demo">
    <header class="chat-demo__header">
      <div>
        <h1>业务协议</h1>
        <p>按多模态 Chat 的 SSE 包、历史 multiAnswer 和非流式 JSON 收成片段树。事件演示仍在 /message-parts。</p>
      </div>
      <div class="chat-demo__actions">
        <button
          v-for="item in fixtures"
          :key="item.id"
          type="button"
          :class="{ 'is-active': item.id === fixtureId }"
          @click="selectFixture(item.id)"
        >
          {{ item.label }}
        </button>
        <button type="button" :disabled="cursor === 0" @click="step(-1)">上一步</button>
        <button type="button" :disabled="cursor >= total" @click="step(1)">下一步</button>
        <button type="button" @click="togglePlay">{{ playing ? '暂停' : '播放' }}</button>
        <button type="button" :disabled="cursor >= total" @click="jumpToEnd">看结果</button>
        <button type="button" @click="reset">重置</button>
      </div>
    </header>
    <p class="chat-demo__stats">{{ statsLine }}</p>
    <details class="map-tree">
      <summary>协议映射树</summary>
      <pre>{{ mapText }}</pre>
    </details>

    <div v-if="fixture.kind === 'error'" class="error-view">
      <pre>{{ errorBody }}</pre>
      <p class="error-bubble">{{ fixture.errorMessage }}</p>
    </div>

    <div v-else class="chat-demo__grid">
      <section class="panel">
        <h2>协议 {{ cursor }}/{{ total }}</h2>
        <ol ref="packetList">
          <li
            v-for="(packet, index) in fixture.packets"
            :key="`${fixture.id}-${index}`"
            :class="{
              'is-done': index < cursor,
              'is-next': index === cursor,
              'is-rejected': rejected.has(index)
            }"
          >
            {{ packetLabel(fixture, packet) }}
          </li>
        </ol>
      </section>

      <section class="panel panel--render">
        <h2>渲染</h2>
        <div class="bubble">
          <p v-if="draft.parts.length === 0" class="empty">还没有片段</p>
          <ChatParts v-else :parts="draft.parts" />
        </div>
        <ul v-if="draft.issues.length" class="issues">
          <li v-for="(issue, index) in draft.issues" :key="index">{{ issue.message }}</li>
        </ul>
      </section>

      <section class="panel">
        <h2>草稿</h2>
        <p class="stack">写入点：{{ stackLabel }}</p>
        <pre>{{ outline }}</pre>
      </section>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
  import { createMessageDraft, reduceMessage, type MessageDraft } from '@nnnb/markdown';
  import { draftOutline } from '../messageParts/demoEvents';
  import ChatParts from './ChatParts.vue';
  import { CHAT_FIXTURES, packetLabel, type ChatFixture } from './fixtures';
  import { createAssembler, feedEnvelope } from './protocol';
  import { formatMap } from './mapTree';

  const fixtures = CHAT_FIXTURES;
  const mapText = formatMap();
  const fixtureId = ref<ChatFixture['id']>('sse');
  const cursor = ref(0);
  const draft = ref<MessageDraft>(createMessageDraft());
  const rejected = ref<Set<number>>(new Set());
  const playing = ref(false);
  const packetList = ref<HTMLOListElement | null>(null);
  let timer = 0;

  const fixture = computed(() => {
    return fixtures.find((item) => item.id === fixtureId.value) ?? fixtures[0];
  });
  const total = computed(() => fixture.value.packets.length);
  const outline = computed(() => draftOutline(draft.value));
  const stackLabel = computed(() =>
    draft.value.stack.length ? draft.value.stack.join(' / ') : '根'
  );
  const statsLine = computed(() => {
    if (fixture.value.kind === 'error') {
      return 'code 0005 · 业务问题 · 文案直接进气泡';
    }
    return `${fixture.value.label} · ${cursor.value}/${total.value} 包 · 问题 ${draft.value.issues.length}`;
  });
  const errorBody = computed(() =>
    JSON.stringify(
      {
        bo: {},
        code: {
          code: '0005',
          msg: fixture.value.errorMessage,
          msgId: 'RetCode.chatError'
        }
      },
      null,
      2
    )
  );

  /**
   * 换一套协议数据。
   *
   * @param id 数据集 id
   */
  function selectFixture(id: ChatFixture['id']): void {
    if (id === fixtureId.value) {
      return;
    }
    stop();
    fixtureId.value = id;
    applyUntil(0);
  }

  /**
   * 前进或后退若干包。适配器有拼包状态，每次都从第一包重放。
   *
   * @param delta 步数，负数表示后退
   */
  function step(delta: number): void {
    const next = Math.max(0, Math.min(total.value, cursor.value + delta));
    if (next === cursor.value) {
      return;
    }
    applyUntil(next);
    if (next >= total.value) {
      stop();
    }
  }

  /**
   * 一次放到最后一包。
   */
  function jumpToEnd(): void {
    stop();
    applyUntil(total.value);
  }

  /**
   * 从第一包重放到目标包。适配器有拼包状态，不能只补最后一包。
   *
   * @param target 已经消费的包数
   */
  function applyUntil(target: number): void {
    const state = createAssembler();
    let next = createMessageDraft();
    const bad = new Set<number>();
    for (let index = 0; index < target; index += 1) {
      const before = next.issues.length;
      const batch = feedEnvelope(state, fixture.value.packets[index]);
      next = batch.reduce((current, event) => reduceMessage(current, event), next);
      if (next.issues.length > before) {
        bad.add(index);
      }
    }
    draft.value = next;
    rejected.value = bad;
    cursor.value = target;
  }

  /**
   * 开始或暂停自动播放。
   */
  function togglePlay(): void {
    if (playing.value) {
      stop();
      return;
    }
    if (cursor.value >= total.value) {
      applyUntil(0);
    }
    playing.value = true;
    timer = window.setInterval(() => {
      if (cursor.value >= total.value) {
        stop();
        return;
      }
      applyUntil(cursor.value + 1);
    }, 450);
  }

  /**
   * 回到第 0 包。
   */
  function reset(): void {
    stop();
    applyUntil(0);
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

  watch(cursor, async () => {
    await nextTick();
    const list = packetList.value;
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
  .chat-demo {
    text-align: left;
  }

  .chat-demo__header {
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

  .chat-demo__header p,
  .stack,
  .empty,
  .issues,
  .error-bubble {
    margin: 0;
    color: #64748b;
    font-size: 13px;
  }

  .chat-demo__stats {
    margin: 0 0 12px;
    color: #475569;
    font-size: 13px;
  }

  .map-tree {
    margin: 0 0 12px;
    color: #334155;
    font-size: 13px;
  }

  .map-tree pre {
    margin-top: 8px;
    max-height: 280px;
  }

  .chat-demo__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 8px;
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

  button.is-active {
    border-color: #bfdbfe;
    background: #eff6ff;
    color: #1d4ed8;
  }

  button:disabled {
    color: #94a3b8;
    cursor: not-allowed;
  }

  .chat-demo__grid {
    display: grid;
    grid-template-columns: minmax(240px, 0.9fr) minmax(280px, 1.1fr) minmax(220px, 0.8fr);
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

  .bubble,
  .error-view {
    max-height: 70vh;
    overflow: auto;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    background: #fff;
    padding: 14px;
  }

  .error-bubble {
    margin-top: 12px;
    color: #b91c1c;
    font-size: 14px;
  }

  .issues {
    margin: 8px 0 0;
    padding-left: 18px;
    color: #b91c1c;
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
    .chat-demo__header,
    .chat-demo__grid {
      display: block;
    }

    .chat-demo__actions,
    .panel {
      margin-top: 12px;
    }
  }
</style>
