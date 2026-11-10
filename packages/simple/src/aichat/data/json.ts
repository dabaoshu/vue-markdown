/**
 * 协议 JSON 的统一入口。解析失败时打日志并返回 null，调用方决定兜底。
 */

/**
 * 解析一段 JSON 文本。
 * @param raw 原始字符串
 * @param label 日志里的字段名
 */
export function readJson(raw: string, label: string): unknown | null {
  try {
    return JSON.parse(raw) as unknown;
  } catch (error) {
    console.warn(`[aichat] ${label} 解析失败`, error);
    return null;
  }
}
