/**
 * 输入框里用 @ 召唤智能体。
 * 键盘、输入、点击都只判断光标前最近一个 @ 到光标之间有没有空格。
 */
import { ref } from 'vue';

/**
 * 从光标前找到最近的 @，并取出后面还没被空格打断的文字。
 * @param targetStr 触发符，这里固定是 @
 * @param text 输入框全文
 * @param position 光标位置
 * @returns 已输入的筛选词，以及这份筛选是否仍然有效
 */
function findStrinSelection(targetStr: string, text: string, position: number): [string, boolean] {
  const strList = text ? text.split('') : [];
  const targetStrPositions = strList.reduce<number[]>((list, curStr, idx) => {
    if (targetStr === curStr && idx < position) {
      list.push(idx + 1);
    }
    return list;
  }, []);
  if (targetStrPositions.length === 0) return ['', false];

  const startIdx = targetStrPositions[targetStrPositions.length - 1];
  const rangeSelection = typeof startIdx === 'number' ? strList.slice(startIdx, position) : [];
  const spaceAt = rangeSelection.indexOf(' ');
  if (spaceAt > -1) return [rangeSelection.slice(0, spaceAt).join(''), false];
  return [rangeSelection.join(''), true];
}

/**
 * @ 智能体的开关和光标位置。方向键要等浏览器先移动光标，再重新匹配。
 */
export function useAppInputMatch() {
  const dropDownShowRef = ref(false);
  const dropDownValueRef = ref('');
  const dropDownActivePositionRef = ref<number | null>(null);

  /**
   * 打开候选，并记下 @ 后面已经打出的筛选词。
   * @param val @ 与光标之间的文字
   */
  const onOpenChange = (val: string): void => {
    dropDownShowRef.value = true;
    dropDownValueRef.value = val;
  };

  /**
   * 关掉候选。空格、点到 @ 外面、或已经选中时调用。
   */
  const onCloseChange = (): void => {
    dropDownShowRef.value = false;
    dropDownValueRef.value = '';
  };

  /**
   * 记下当前光标，选中智能体时用它切掉 @ 片段。
   * @param val 光标下标
   */
  const onUpdatePosition = (val: number): void => {
    dropDownActivePositionRef.value = val;
  };

  /**
   * 按当前光标决定候选开还是关。
   * @param text 输入框全文
   * @param selectionStart 光标位置
   */
  const match = (text: string, selectionStart: number): void => {
    const [needVal, active] = findStrinSelection('@', text, selectionStart);
    if (active) onOpenChange(needVal);
    else onCloseChange();
  };

  /**
   * 输入召唤 @ 智能体。刚打出 @ 时直接打开，之后只在候选还开着时继续筛。
   * @param event 输入事件
   */
  const onInputValue = (event: Event): void => {
    const input = event.target as HTMLTextAreaElement;
    const text = input.value;
    onUpdatePosition(input.selectionStart);
    const data = (event as InputEvent).data;
    if (data === '@') {
      dropDownActivePositionRef.value = input.selectionStart;
      onOpenChange('');
      return;
    }
    if (dropDownShowRef.value) match(text, input.selectionStart);
  };

  /**
   * 方向键移动后重新判断光标是否还在 @ 片段里。
   * @param event 键盘事件
   */
  const onKeydown = (event: KeyboardEvent): void => {
    const direction = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
    if (!direction.includes(event.key)) return;
    window.setTimeout(() => {
      const input = event.target as HTMLTextAreaElement;
      onUpdatePosition(input.selectionStart);
      match(input.value, input.selectionStart);
    }, 0);
  };

  /**
   * 点击输入框时，按点击后的光标决定要不要打开候选。
   * @param event 点击事件
   */
  const onClick = (event: MouseEvent): void => {
    const input = event.target as HTMLTextAreaElement;
    onUpdatePosition(input.selectionStart);
    match(input.value, input.selectionStart);
  };

  return {
    dropDownShowRef,
    dropDownValueRef,
    dropDownActivePositionRef,
    onInputValue,
    onKeydown,
    onClick,
    onCloseChange
  };
}
