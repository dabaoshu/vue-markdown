/**
 * 演示夹具与上传样例一致：history.json 是对话历史，stream.ndjson 是同一轮的流式输出。
 */
import historyRaw from './fixtures/history.json?raw';
import streamRaw from './fixtures/stream.ndjson?raw';
import { questionFromRow } from '../data/parseHistory';
import { parseStreamDocument, parseStreamLine } from '../data/parseStream';
import type { HistoryPayload, StreamEvent } from '../data/types';

/** 流式 NDJSON 原文。 */
export const streamNdjson = streamRaw.replace(/^\uFEFF/, '');

/** 演示页回放用的真实流事件。 */
export const streamEvents: StreamEvent[] = parseStreamDocument(streamNdjson);

/** 历史接口原文。 */
export const historyPayload = JSON.parse(historyRaw.replace(/^\uFEFF/, '')) as HistoryPayload;

/**
 * 流式样例对应的用户问题。只读第一行拿 messageId，再从历史取原文。
 */
export const streamUserText = (() => {
  const firstLine = streamNdjson.split(/\r?\n/, 1)[0] ?? '';
  const messageId = parseStreamLine(firstLine)?.messageId;
  const row = (historyPayload.rows ?? []).find((item) => item.id === messageId);
  return row ? questionFromRow(row) : '';
})();
