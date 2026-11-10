/**
 * 把用户侧输入收成一条可展示的原文。
 * 二次确认的排版与历史上的「已确认选项」一致：题干一行，选项一行。
 */
import type { ConfirmAnswer } from './types';

/**
 * 普通输入。去掉首尾空白，中间换行保留。
 * @param raw 输入框里的原文
 */
export function composePlainText(raw: string): string {
  return raw.trim();
}

/**
 * 把已选题目拼成下一轮用户消息。
 * @param answers 二次确认的选择结果
 */
export function composeConfirmationText(answers: readonly ConfirmAnswer[]): string {
  const lines = ['已确认选项：'];
  answers.forEach((answer, index) => {
    const picked = answer.values.filter((value) => value.trim() !== '');
    if (!answer.title.trim() || picked.length === 0) return;
    lines.push(`${index + 1}. ${answer.title}`);
    lines.push(picked.join('、'));
  });
  return lines.length > 1 ? lines.join('\n') : '';
}
