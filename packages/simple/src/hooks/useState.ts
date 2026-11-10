/**
 * 带函数更新的本地状态。用法对齐 zgs 的 useState：
 * 直接传入新值，或传入函数，用上一份状态算出新值。
 */
import { cloneDeep } from 'lodash';
import { reactive, ref, unref, type Ref } from 'vue';

/**
 * 建立一份 ref 状态，以及能按上一份值更新的方法。
 * @param initialValue 初始值
 * @returns 状态 ref，以及 setState
 */
export function useState<T>(initialValue: T): readonly [Ref<T>, (newState: T | ((prevState: T) => T)) => void] {
  const state = ref(initialValue) as Ref<T>;

  /**
   * 写入新状态。传入函数时，参数是当前值。
   * @param newState 新值，或由上一份值算出新值的函数
   */
  const setState = (newState: T | ((prevState: T) => T)): void => {
    if (typeof newState === 'function') {
      state.value = (newState as (prevState: T) => T)(unref(state));
      return;
    }
    state.value = unref(newState) as T;
  };

  return [state, setState] as const;
}

/**
 * 建立一份 reactive 状态。setState 按字段覆盖，resetForm 回到初始值。
 * @param initialValues 初始字段
 * @returns 状态对象、按字段覆盖的方法、重置方法
 */
export function useReactiveState<T extends Record<string, unknown>>(
  initialValues: T
): readonly [T, (values: Partial<T>) => void, () => void] {
  const state = reactive(cloneDeep(initialValues)) as T;

  /**
   * 按传入字段覆盖当前状态，未出现的字段保持不变。
   * @param values 要写入的字段
   */
  const setState = (values: Partial<T>): void => {
    (Object.keys(values) as (keyof T)[]).forEach((key) => {
      state[key] = values[key] as T[keyof T];
    });
  };

  /**
   * 清空现有字段后，再写回初始值。
   */
  const resetForm = (): void => {
    (Object.keys(state) as (keyof T)[]).forEach((key) => {
      state[key] = undefined as T[keyof T];
    });
    setState(cloneDeep(initialValues));
  };

  return [state, setState, resetForm] as const;
}
