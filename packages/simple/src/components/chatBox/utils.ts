/**
 * 对话列的纯函数。不持有界面状态。
 */
import type { ChatMessage } from '../../aichat/data/types';

/**
 * 用第一条用户消息作为历史标题。
 * @param messages 当前轮次
 */
export function titleOf(messages: ChatMessage[]): string {
  const user = messages.find((message) => message.role === 'user' && message.text.trim());
  const text = user?.text.trim() ?? '';
  return text ? text.split('\n')[0].slice(0, 24) : '新对话';
}
