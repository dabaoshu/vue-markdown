/**
 * Web 端跳转。url、下载和弹层在这里处理，移动端字段只提示。
 */
import { ref } from 'vue';
import type { AnswerNotify } from './answerPart';

/** 一次跳转要让界面做的事。 */
export type RedirectEffect =
  | { type: 'opened' }
  | { type: 'toast'; text: string }
  | { type: 'alert'; title: string; markdown: string };

/**
 * @param value 任意值
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * 解析一层或两层 JSON。失败时返回 null。
 * @param raw 协议里的 JSON 字符串
 */
function readObject(raw: string): Record<string, unknown> | null {
  try {
    let value: unknown = JSON.parse(raw);
    if (typeof value === 'string') value = JSON.parse(value);
    return isRecord(value) ? value : null;
  } catch (error) {
    console.error('[redirect] JSON 无法解析', error);
    return null;
  }
}

/**
 * 把弹层 contents 收成 Markdown。
 * @param contents 字符串或模态数组
 */
function contentsMarkdown(contents: unknown): string {
  let value = contents;
  if (typeof value === 'string') {
    const source = value;
    try {
      value = JSON.parse(source) as unknown;
    } catch (error) {
      console.error('[redirect] 弹层正文不是 JSON', error);
      return source;
    }
  }
  if (!Array.isArray(value)) return '';
  return value
    .map((item) => (isRecord(item) && typeof item.content === 'string' ? item.content : ''))
    .filter((item) => item.trim() !== '')
    .join('\n\n');
}

/**
 * 决定这次 redirect 在 Web 上怎么表现。
 * @param raw redirect 原文
 * @param tips 当前端打不开时的提示
 */
export function resolveRedirect(raw: string, tips: string): RedirectEffect {
  const parsed = raw.trim() ? readObject(raw) : null;
  if (!parsed) return { type: 'toast', text: tips || '当前端暂不支持' };
  if (typeof parsed.url === 'string' && parsed.url) {
    window.open(parsed.url, '_blank', 'noopener');
    return { type: 'opened' };
  }
  const download = typeof parsed.download === 'string' ? readObject(parsed.download) : null;
  const downloadUrl =
    download && typeof download.downloadUrl === 'string' ? download.downloadUrl : '';
  if (downloadUrl) {
    window.open(downloadUrl, '_blank', 'noopener');
    return { type: 'opened' };
  }
  if (typeof parsed.alert === 'string' && parsed.alert) {
    const alert = readObject(parsed.alert);
    const title = alert && typeof alert.title === 'string' ? alert.title : '详情';
    const markdown = alert ? contentsMarkdown(alert.contents) : parsed.alert;
    return { type: 'alert', title, markdown };
  }
  if (parsed.h5 || parsed.rn || parsed.native) {
    return { type: 'toast', text: tips || '当前端暂不支持' };
  }
  return { type: 'toast', text: tips || '当前端暂不支持' };
}

/**
 * 给按钮、角标和溯源共用的弹层状态。
 * @param notify 打不开时的提示
 */
export function useRedirect(notify: AnswerNotify) {
  const alertTitle = ref('');
  const alertBody = ref('');

  /**
   * 执行跳转。弹层留给组件渲染。
   * @param raw redirect 原文
   * @param tips 移动端字段的提示
   */
  const run = (raw: string, tips: string): void => {
    const effect = resolveRedirect(raw, tips);
    if (effect.type === 'toast') notify(effect.text);
    if (effect.type === 'alert') {
      alertTitle.value = effect.title;
      alertBody.value = effect.markdown;
    }
  };

  /**
   * 关掉弹层。
   */
  const closeAlert = (): void => {
    alertTitle.value = '';
    alertBody.value = '';
  };

  return { alertTitle, alertBody, run, closeAlert };
}
