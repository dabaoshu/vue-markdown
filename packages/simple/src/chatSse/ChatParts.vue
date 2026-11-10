<template>
  <div class="chat-parts">
    <template v-for="part in parts" :key="part.id">
      <section
        v-if="part.kind === 'process' && part.container"
        class="process-box"
        :class="{ 'is-settled': part.phase === 'settled' }"
      >
        <header class="process">
          <span class="process__dot" aria-hidden="true" />
          {{ part.text }}
        </header>
        <ChatParts v-if="part.children.length" :parts="part.children" />
      </section>

      <p v-else-if="part.kind === 'process'" class="process">
        <span class="process__dot" aria-hidden="true" />
        {{ part.text }}
      </p>

      <div v-else-if="part.kind === 'markdown' && part.text" class="markdown">
        <VueMarkdown :source="part.text" />
      </div>

      <section v-else-if="part.kind === 'tool'" class="tool">
        <header class="tool__header">
          <span class="tool__name">{{ part.name }}</span>
          <span class="tool__phase" :data-phase="part.phase">{{ phaseLabel(part.phase) }}</span>
        </header>
        <p v-if="part.error" class="tool__error">{{ part.error }}</p>
        <ChatParts v-if="part.children.length" :parts="part.children" />
      </section>

      <section v-else-if="part.kind === 'block'" class="block">
        <img
          v-if="imageOf(part)"
          class="image"
          :src="imageOf(part)?.url"
          :alt="imageOf(part)?.name || '图片'"
        />
        <a
          v-else-if="linkOf(part)"
          class="link"
          :href="linkOf(part)?.url"
          target="_blank"
          rel="noreferrer"
        >
          {{ linkOf(part)?.name || linkOf(part)?.url }}
        </a>
        <div v-else-if="fileOf(part)" class="file">
          <strong>{{ fileOf(part)?.fileName }}</strong>
          <span v-if="fileOf(part)?.fileSize">{{ fileOf(part)?.fileSize }} 字节</span>
          <span v-if="part.type === 'UndoneFile'">未完成</span>
        </div>
        <ul v-else-if="recommendOf(part)" class="recommend">
          <li v-for="item in recommendOf(part)" :key="item">{{ item }}</li>
        </ul>
        <div v-else-if="questionsOf(part)" class="confirm">
          <p v-for="item in questionsOf(part)" :key="item.title">
            <strong>{{ item.title }}</strong>
            <span>{{ item.options.join(' / ') }}</span>
          </p>
        </div>
        <pre v-else>{{ formatData(part.data) }}</pre>
      </section>
    </template>
  </div>
</template>

<script lang="ts" setup>
  import type { Part, ToolPhase } from '@nnnb/markdown';
  import VueMarkdown from '../components/markdown';

  defineOptions({ name: 'ChatParts' });

  defineProps<{
    /** 同一层要按顺序画的片段 */
    parts: Part[];
  }>();

  interface ImageData {
    url: string;
    name: string;
  }

  interface LinkData {
    url: string;
    name: string;
  }

  interface FileData {
    fileName: string;
    fileSize?: number;
  }

  interface QuestionData {
    title: string;
    options: string[];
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
        console.error('[chat-sse] 未知工具阶段', unexpected);
        return '';
      }
    }
  }

  /**
   * 图片块。地址还没拼成 http 时先不当图片。
   *
   * @param part 片段
   * @returns 图片。不是图片块时返回 null
   */
  function imageOf(part: Part): ImageData | null {
    if (part.kind !== 'block' || (part.type !== 'image' && part.type !== 'icon')) {
      return null;
    }
    const record = recordOf(part.data);
    if (!record || typeof record.url !== 'string' || !/^https?:\/\//.test(record.url)) {
      return null;
    }
    return { url: record.url, name: typeof record.name === 'string' ? record.name : '' };
  }

  /**
   * 链接块。
   *
   * @param part 片段
   * @returns 链接。不是链接块时返回 null
   */
  function linkOf(part: Part): LinkData | null {
    if (part.kind !== 'block' || part.type !== 'link') {
      return null;
    }
    const record = recordOf(part.data);
    if (!record || typeof record.url !== 'string') {
      return null;
    }
    return { url: record.url, name: typeof record.name === 'string' ? record.name : '' };
  }

  /**
   * 文件块。半截 JSON 还没有 fileName 时继续走原文。
   *
   * @param part 片段
   * @returns 文件。不是完整文件时返回 null
   */
  function fileOf(part: Part): FileData | null {
    if (part.kind !== 'block' || (part.type !== 'File' && part.type !== 'UndoneFile')) {
      return null;
    }
    const record = recordOf(part.data);
    if (!record || typeof record.fileName !== 'string') {
      return null;
    }
    return {
      fileName: record.fileName,
      fileSize: typeof record.fileSize === 'number' ? record.fileSize : undefined
    };
  }

  /**
   * 推荐问。适配器已经截过条数和字数。
   *
   * @param part 片段
   * @returns 问句。不是推荐块时返回 null
   */
  function recommendOf(part: Part): string[] | null {
    if (part.kind !== 'block' || part.type !== 'recommend' || !Array.isArray(part.data)) {
      return null;
    }
    return part.data.filter((item): item is string => typeof item === 'string');
  }

  /**
   * 二次确认。实际返回的 content 是题目数组。
   *
   * @param part 片段
   * @returns 题目。不是确认块时返回 null
   */
  function questionsOf(part: Part): QuestionData[] | null {
    if (part.kind !== 'block' || part.type !== 'confirmation' || !Array.isArray(part.data)) {
      return null;
    }
    const questions: QuestionData[] = [];
    for (const item of part.data) {
      const record = recordOf(item);
      if (!record || typeof record.title !== 'string' || !Array.isArray(record.options)) {
        continue;
      }
      const options = record.options.filter((option): option is string => typeof option === 'string');
      questions.push({ title: record.title, options });
    }
    return questions;
  }

  /**
   * 读一个普通对象。
   *
   * @param data 任意数据
   * @returns 对象。不是对象时返回 null
   */
  function recordOf(data: unknown): Record<string, unknown> | null {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return null;
    }
    return data as Record<string, unknown>;
  }

  /**
   * 未识别的块按 JSON 展示。
   *
   * @param data 任意 data
   * @returns 给 pre 用的文本
   */
  function formatData(data: unknown): string {
    try {
      return JSON.stringify(data, null, 2);
    } catch (error) {
      console.error('[chat-sse] block 数据无法序列化', error);
      return '';
    }
  }
</script>

<style scoped lang="scss">
  .chat-parts {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .process-box,
  .tool,
  .block {
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    background: #fff;
    padding: 10px 12px;
  }

  .process-box {
    border-color: #dbeafe;
    background: #f8fafc;
  }

  .process-box.is-settled {
    border-color: #e2e8f0;
    background: #fff;
  }

  .process {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    color: #1d4ed8;
    font-size: 13px;
  }

  .is-settled .process {
    color: #64748b;
  }

  .process__dot {
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: currentColor;
  }

  .process-box .chat-parts,
  .tool .chat-parts {
    margin-top: 10px;
  }

  .markdown :deep(p) {
    margin: 0;
  }

  .tool__header {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .tool__name {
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

  .tool__phase[data-phase='succeeded'] {
    background: #dcfce7;
    color: #15803d;
  }

  .tool__error {
    margin: 8px 0 0;
    color: #b91c1c;
    font-size: 13px;
  }

  .image {
    display: block;
    max-width: 100%;
    border-radius: 8px;
  }

  .link {
    color: #1d4ed8;
    font-size: 14px;
  }

  .file {
    display: flex;
    flex-direction: column;
    gap: 4px;
    color: #334155;
    font-size: 13px;
  }

  .recommend {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .recommend li {
    padding: 4px 10px;
    border: 1px solid #bfdbfe;
    border-radius: 999px;
    color: #1d4ed8;
    font-size: 13px;
  }

  .confirm p {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0 0 8px;
    color: #334155;
    font-size: 13px;
  }

  .confirm span {
    color: #64748b;
  }

  pre {
    margin: 0;
    white-space: pre-wrap;
    word-break: break-all;
    color: #334155;
    font-size: 12px;
  }
</style>
