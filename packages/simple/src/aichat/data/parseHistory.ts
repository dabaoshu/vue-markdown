/**
 * 历史列表转消息。rows 为时间倒序，这里翻成对话顺序。
 * 有 multiAnswer 时不用 answer：answer 里的折叠都变成了同一个「[折叠块]」。
 */
import { assistantFromCursor, userMessage } from './messages';
import { reduceParts, toRawPart } from './reduceBlocks';
import type { ChatMessage, HistoryPayload, HistoryPart, HistoryRow, RawPart } from './types';

/**
 * 把历史块列表收成 RawPart，丢掉未知类型。
 * @param parts multiQuestion 或 multiAnswer
 */
function readParts(parts: readonly HistoryPart[] | undefined): RawPart[] {
  if (!parts) return [];
  const list: RawPart[] = [];
  for (const part of parts) {
    const raw = toRawPart(part);
    if (raw) list.push(raw);
  }
  return list;
}

/**
 * 用户气泡文案。优先拼接 multiQuestion 里的 text，否则用 question。
 * @param row 一轮历史
 */
export function questionFromRow(row: HistoryRow): string {
  const texts = readParts(row.multiQuestion)
    .filter((part) => part.type === 'text')
    .map((part) => part.content);
  const joined = texts.join('');
  if (joined.trim()) return joined;
  return row.question ?? '';
}

/**
 * 一轮历史拆成用户消息和助手消息。
 * @param row 一轮历史
 */
function rowToMessages(row: HistoryRow): ChatMessage[] {
  const id = row.id ?? 0;
  const parts = readParts(row.multiAnswer);
  const reduced =
    parts.length > 0
      ? reduceParts(parts)
      : reduceParts([
          {
            type: 'text',
            content: row.answer ?? '',
            status: 0,
            name: '',
            width: null,
            height: null,
            redirect: ''
          }
        ]);
  return [
    userMessage(`${id}-user`, questionFromRow(row)),
    assistantFromCursor(`${id}-assistant`, reduced, { appName: row.app?.name ?? '' })
  ];
}

/**
 * 历史分页转正序消息。不修改入参 rows。
 * @param payload 历史接口 JSON
 */
export function historyToMessages(payload: HistoryPayload): ChatMessage[] {
  const rows = [...(payload.rows ?? [])].reverse();
  return rows.flatMap((row) => rowToMessages(row));
}
