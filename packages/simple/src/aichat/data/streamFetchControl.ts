/**
 * 本地样例回放。由调用方直接传入事件，不代替 streamFetch 的真实请求。
 * 对应 zgs 的 StreamFetchContorller：只负责把下一段交给 onMessage，再结束。
 */
import type { StreamEvent } from './types';

/**
 * 用一段已有事件模拟流式输出。
 */
export class StreamFetchController {
  /**
   * @param onFinish 全部交完，或被中止之后调用
   * @param onMessage 每消费一条事件调用一次。调用方应立刻写入消息树
   * @param events 本轮要回放的事件，控制器不保留到消息上
   * @param abortSignal 中止控制。reason 为 finish 时把剩余事件一次交完
   */
  constructor(
    private onFinish: () => void,
    private onMessage: (event: StreamEvent) => void,
    private events: readonly StreamEvent[],
    private abortSignal: AbortController
  ) {}

  /**
   * 按相邻事件的间隔往外推，推完后结束。
   */
  start = async (): Promise<void> => {
    await this.output();
    this.finish();
  };

  /**
   * 逐条交给 onMessage。中止后不再等待。
   */
  private output = async (): Promise<void> => {
    for (let index = 0; index < this.events.length; index += 1) {
      if (this.abortSignal.signal.aborted) {
        if (this.abortSignal.signal.reason === 'finish') {
          for (const event of this.events.slice(index)) this.onMessage(event);
        }
        return;
      }
      const event = this.events[index];
      this.onMessage(event);
      if (index === this.events.length - 1) return;
      await this.delay(index === 13 ? 600 : this.pauseBeforeNext(index));
    }
  };

  /**
   * 算出到下一条要等多久。
   * 60 秒以内的 queryTime 当作本地停顿；更大的是时间戳，只取和下一行的差值。
   * 差值为 0 时按一帧推进。样例里整段是同一个时间戳，不能拿它去 sleep。
   * @param index 刚交出去的那一条
   */
  private pauseBeforeNext(index: number): number {
    const current = this.events[index]?.queryTime ?? 0;
    if (current >= 0 && current <= 60_000) return current;
    const next = this.events[index + 1]?.queryTime ?? current;
    const gap = next - current;
    if (gap > 0 && gap <= 60_000) return gap;
    return 16;
  }

  /**
   * 等待下一帧。中止信号会立刻解开等待。
   * @param ms 等待毫秒
   */
  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => {
      if (this.abortSignal.signal.aborted) {
        resolve();
        return;
      }
      const timer = window.setTimeout(resolve, ms);
      this.abortSignal.signal.addEventListener(
        'abort',
        () => {
          window.clearTimeout(timer);
          resolve();
        },
        { once: true }
      );
    });
  }

  /**
   * 通知调用方这一轮回放可以收口。
   */
  finish = (): void => {
    this.onFinish();
  };
}
