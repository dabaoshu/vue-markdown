/**
 * 业务对话的流式请求。
 * 响应是 JSON Lines：fetch 读 ReadableStream，按行解析。空行表示结束。
 * 开发环境不发请求，直接回放 stream.ndjson。
 */
import { streamEvents } from '../demo/fixtures';
import { parseStreamLine } from './parseStream';
import { StreamFetchController } from './streamFetchControl';
import type { StreamEvent } from './types';

/** 开发环境走样例回放。 */
const isDev = import.meta.env.DEV === true;

/** 一轮流式请求的入参。data 原样作为 JSON 请求体。 */
export interface StreamFetchProps {
  /** 开发环境不使用。正式环境必填。 */
  url?: string;
  data: object;
  onMessage: (event: StreamEvent) => void;
  abortSignal: AbortController;
  headers?: Record<string, string>;
}

/** streamFetch 正常结束时交回的文本。界面不靠它渲染。 */
export interface StreamFetchResult {
  responseText: string;
}

const TIMEOUT_MS = 10 * 60 * 1000;

/**
 * 流式请求失败。调用方用 message 提示。
 */
export class StreamFetchError extends Error {
  name = 'StreamFetchError';

  /**
   * @param message 给界面看的说明
   */
  constructor(message: string) {
    super(message);
  }
}

/**
 * 发起流式对话。开发环境回放样例，否则请求 url。
 * @param props 地址、请求体、逐条回调和中止控制
 */
export async function streamFetch(props: StreamFetchProps): Promise<StreamFetchResult> {
  const abortCtrl = props.abortSignal;
  const timeoutId = window.setTimeout(() => {
    abortCtrl.abort('Time out');
  }, TIMEOUT_MS);
  let responseText = '';

  /**
   * 消费一条事件，并累计 result 作为返回文本。
   * @param event 刚解析出的一行
   */
  const deliver = (event: StreamEvent): void => {
    responseText += event.result;
    props.onMessage(event);
  };

  try {
    if (isDev) {
      await new StreamFetchController(() => undefined, deliver, streamEvents, abortCtrl).start();
      return { responseText };
    }
    if (!props.url) throw new StreamFetchError('缺少接口地址');
    await readLines(props.url, props, abortCtrl, deliver);
    return { responseText };
  } catch (error) {
    if (abortCtrl.signal.aborted && abortCtrl.signal.reason !== 'Time out') return { responseText };
    if (abortCtrl.signal.reason === 'Time out') throw new StreamFetchError('响应超时');
    throw error instanceof StreamFetchError ? error : new StreamFetchError(errorText(error));
  } finally {
    window.clearTimeout(timeoutId);
  }
}

/**
 * 用 fetch 读取响应体，按换行拆成 JSON。空行结束，不再往下读。
 * @param url 接口地址
 * @param props 请求参数
 * @param abortCtrl 中止控制
 * @param deliver 把一条事件交给调用方
 */
async function readLines(
  url: string,
  props: StreamFetchProps,
  abortCtrl: AbortController,
  deliver: (event: StreamEvent) => void
): Promise<void> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/x-ndjson, application/json',
      ...props.headers
    },
    signal: abortCtrl.signal,
    body: JSON.stringify(props.data)
  });
  if (!response.ok) {
    throw new StreamFetchError((await response.text()) || `HTTP ${response.status}`);
  }
  const reader = response.body?.getReader();
  if (!reader) throw new StreamFetchError('响应没有内容');
  const decoder = new TextDecoder();
  let buffer = '';
  let ended = false;
  let streamDone = false;
  while (!ended) {
    const chunk = await reader.read();
    if (chunk.done) streamDone = true;
    buffer += chunk.done ? decoder.decode() : decoder.decode(chunk.value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = streamDone ? '' : (lines.pop() ?? '');
    for (const line of lines) {
      if (!line.trim()) {
        ended = true;
        break;
      }
      const event = parseStreamLine(line);
      if (event) deliver(event);
    }
    if (streamDone) break;
  }
  if (!ended && buffer.trim()) {
    const event = parseStreamLine(buffer);
    if (event) deliver(event);
  }
  if (!streamDone) {
    try {
      await reader.cancel();
    } catch {
      // 对端已经关掉时，取消读流会失败，不影响已解析的行。
    }
  }
}

/**
 * 把未知错误收成一句说明。
 * @param error 捕获到的值
 */
function errorText(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return '响应过程出现异常';
}
