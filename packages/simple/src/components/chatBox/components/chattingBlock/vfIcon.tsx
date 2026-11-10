/**
 * 源页思考步骤用的线性图标。
 */
const ICONS: Record<string, string> = {
  memory: 'M12 7v5l3 2M12 3v2M12 19v2M3 12h2M19 12h2',
  list: 'M4 6h16M4 12h16M4 18h10',
  globe: 'M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z',
  search: 'M15.5 15.5L21 21',
  cmd: 'M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14',
  read: 'M4 7h5l3 3 3-3h5M4 17h5l3-3 3 3h5',
  write: 'M4 3h12v18H4zM8 8h4M8 12h4M8 16h3',
  cloud: 'M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.5-.8A4.5 4.5 0 0 0 7 18z'
};

/** 展开箭头。 */
export const CHEVRON = 'M6 9l6 6 6-6';

/** 状态条上的尖角。 */
export const CARET = 'M6 15l6-6 6 6';

/** 一条描边路径。extra 画在主路径前面，用来补圆环。 */
export function VfSvg(props: { d: string; extra?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {props.extra ? <path d={props.extra} /> : null}
      <path d={props.d} />
    </svg>
  );
}

/**
 * 按动作标题选源页那组线性图标。
 * @param title 工具折叠标题
 */
export function iconOf(title: string): { d: string; extra?: string } {
  if (title.startsWith('记忆召回')) return { d: ICONS.memory, extra: 'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0' };
  if (title.startsWith('列出目录')) return { d: ICONS.list };
  if (title.startsWith('互联网搜索')) return { d: ICONS.globe, extra: 'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0' };
  if (title.startsWith('读取文件')) return { d: ICONS.read };
  if (title.startsWith('写入文件')) return { d: ICONS.write };
  if (title.startsWith('上传')) return { d: ICONS.cloud };
  if (title.startsWith('执行命令')) return { d: ICONS.cmd };
  return { d: 'M10.5 10.5m-6.5 0a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0', extra: ICONS.search };
}
