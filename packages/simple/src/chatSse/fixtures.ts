import type { ModalPiece, SseEnvelope } from './protocol';

/** 文档示例里的话题 id */
const CHAT_UUID = '859f429496542ca2d857d0f3e394b7c3';

const FILE_CONTENT = JSON.stringify({
  fileName: '员工请假项目计划思维导图.md',
  fileKey: 'f012bb06-ad86-45cb-aff7-8d04fc2884a4',
  fileSize: 3137,
  security: 'PUBLIC',
  downloadUrl:
    'https://172.16.141.51:5030/zte-km-cloududm-clouddisk/static/objects/download/ACM300/f012bb06-ad86-45cb-aff7-8d04fc2884a4'
});

/** 第 4 条超长，用来验证单条 100 字上限；前 3 条合法问句会被留下 */
const RECOMMEND_CONTENT = JSON.stringify([
  '调整思维导图结构',
  '补充项目细节',
  '导出为 PDF 格式',
  '这条推荐问故意写得很长，用来确认适配器会丢掉超过一百个字的条目，不能把它显示到推荐列表里。'
]);

const CONFIRM_CONTENT = JSON.stringify([
  {
    type: 'SINGLE',
    title: '您希望生成思维导图的主题是什么？',
    options: ['项目计划', '学习总结', '产品功能', '会议记录', '其他主题']
  },
  {
    type: 'SINGLE',
    title: '您是否有现成的文档需要转换？',
    options: ['有，提供文件名', '没有，手动输入内容']
  }
]);

/** 一套可播放的业务数据 */
export interface ChatFixture {
  id: 'sse' | 'history' | 'json' | 'confirm' | 'error';
  label: string;
  kind: 'sse' | 'history' | 'json' | 'error';
  /** SSE 包。历史和非流式会先收成同样的包再播放 */
  packets: SseEnvelope[];
  /** 错误返回没有包，直接展示 msg */
  errorMessage: string;
}

/**
 * 业务方演示用的五套数据。
 * SSE 按接口文档拆包；历史和二次确认按实际 multiAnswer；非流式按文档里的 bo.result。
 */
export const CHAT_FIXTURES: ChatFixture[] = [
  {
    id: 'sse',
    label: 'SSE 流式',
    kind: 'sse',
    packets: buildSsePackets(),
    errorMessage: ''
  },
  {
    id: 'history',
    label: '历史记录',
    kind: 'history',
    packets: [
      ...historyPackets(historyPieces()),
      stopPacket()
    ],
    errorMessage: ''
  },
  {
    id: 'json',
    label: '非流式',
    kind: 'json',
    packets: [
      ...historyPackets(jsonPieces()),
      stopPacket()
    ],
    errorMessage: ''
  },
  {
    id: 'confirm',
    label: '二次确认',
    kind: 'history',
    packets: [
      ...historyPackets(confirmPieces()),
      stopPacket()
    ],
    errorMessage: ''
  },
  {
    id: 'error',
    label: '错误返回',
    kind: 'error',
    packets: [],
    errorMessage: '很抱歉，我不能支持或鼓励任何形式的暴恐问题解答。'
  }
];

/**
 * 左侧列表上的一行。SSE 显示 data 行，历史显示模态类型。
 *
 * @param fixture 当前数据集
 * @param packet 一个包
 * @returns 短标签
 */
export function packetLabel(fixture: ChatFixture, packet: SseEnvelope): string {
  if (packet.finishReason === 'stop') {
    return 'finishReason stop';
  }
  const status = packet.status ?? 0;
  if (fixture.kind === 'sse') {
    return `data status=${status}  ${preview(packet.result)}`;
  }
  return `${pieceType(packet.result)}  ${preview(packet.result)}`;
}

/**
 * 一个完整模态包。status 固定为 0。
 *
 * @param piece 模态
 * @returns SSE 包
 */
function piecePacket(piece: ModalPiece): SseEnvelope {
  return {
    chatUuid: CHAT_UUID,
    finishReason: '',
    status: 0,
    result: JSON.stringify(piece)
  };
}

/**
 * 拆包中的一包。result 已经是模态对象的 JSON 字符串。
 *
 * @param status 传输状态
 * @param result 模态 JSON 字符串
 * @returns SSE 包
 */
function rawPacket(status: number, result: string): SseEnvelope {
  return {
    chatUuid: CHAT_UUID,
    finishReason: '',
    status,
    result
  };
}

/**
 * 一轮结束。
 *
 * @returns finishReason 为 stop 的包
 */
function stopPacket(): SseEnvelope {
  return {
    chatUuid: CHAT_UUID,
    finishReason: 'stop',
    status: 0,
    result: ''
  };
}

/**
 * 历史条目转成完整包，方便和 SSE 走同一套适配器。
 *
 * @param pieces multiAnswer 或 bo.result 里的模态
 * @returns 完整包
 */
function historyPackets(pieces: readonly ModalPiece[]): SseEnvelope[] {
  return pieces.map(piecePacket);
}

/**
 * 折叠 content。实际返回里这是一层 JSON 字符串。
 *
 * @param title 折叠标题
 * @param foldStyle 空字符串、think 或 button
 * @returns JSON 字符串
 */
function foldContent(title: string, foldStyle = ''): string {
  return JSON.stringify({
    iconUrl: '',
    fold: foldStyle === 'think' ? 'true' : '',
    foldStyle,
    content: title,
    expanded: true
  });
}

/**
 * SSE 示例。过程文案会替换，图片按文档拆成 3 包，文件用 status 3 先显示半截。
 *
 * @returns 按到达顺序排列的包
 */
function buildSsePackets(): SseEnvelope[] {
  const fileCut = FILE_CONTENT.indexOf('fileKey');
  return [
    piecePacket({ type: 'process', content: '思考中，请稍后' }),
    piecePacket({ type: 'process', content: '正在查看工作目录' }),
    ...historyPackets(storyPieces()),
    rawPacket(
      2,
      '{"content":"https://icenterapi.zte.com.cn/","type":"image","name":"这是一张图片","height":50,"width":40}'
    ),
    rawPacket(2, '{"content":"group1/M04/B9/9D","type":"image"}'),
    rawPacket(1, '{"content":"/CjYTPWTxc-OANAN5AAEQ_9ZQhQo141.png","type":"image"}'),
    rawPacket(
      3,
      JSON.stringify({ type: 'File', content: FILE_CONTENT.slice(0, fileCut) })
    ),
    rawPacket(
      1,
      JSON.stringify({ type: 'File', content: FILE_CONTENT.slice(fileCut) })
    ),
    piecePacket({ type: 'recommend', content: RECOMMEND_CONTENT }),
    piecePacket({ type: 'hidden', content: '这一段只进上下文，气泡里不显示。' }),
    stopPacket()
  ];
}

/**
 * 实际回复里的折叠和正文。文件、推荐问由调用方按自己的传输方式接上。
 *
 * @returns multiAnswer 风格的模态
 */
function storyPieces(): ModalPiece[] {
  return [
    { type: 'foldStart', content: foldContent('任务执行中...') },
    { type: 'foldStart', content: foldContent('思考中...', 'think') },
    {
      type: 'text',
      content: '用户想要生成关于员工请假的项目计划思维导图，我需要先查看工作目录。\n'
    },
    { type: 'foldEnd', content: foldContent('已深度思考') },
    {
      type: 'text',
      content: '\n\n我来帮您生成关于「员工请假」的项目计划思维导图。先看一下有没有相关文档。\n\n'
    },
    { type: 'foldStart', content: foldContent('列出目录 files', 'button') },
    {
      type: 'text',
      content: '```列出目录 输入\n{\n  "path": "/workspace/user/files"\n}\n```\n```列出目录 输出\n[\'/workspace/user/files/snake.py\']\n```\n'
    },
    { type: 'foldEnd', content: foldContent('列出目录 files 执行耗时：17ms') },
    { type: 'foldStart', content: foldContent('思考中...', 'think') },
    {
      type: 'text',
      content: '工作目录中没有相关文档，需要直接创建思维导图文件。\n'
    },
    { type: 'foldEnd', content: foldContent('已深度思考') },
    {
      type: 'foldStart',
      content: foldContent('写入文件 员工请假项目计划思维导图.md', 'button')
    },
    {
      type: 'text',
      content: '```写入文件 输入\n{\n  "file_path": "/workspace/user/files/员工请假项目计划思维导图.md"\n}\n```\n```写入文件 输出\n{"success": true}\n```\n'
    },
    {
      type: 'foldEnd',
      content: foldContent('写入文件 员工请假项目计划思维导图.md 执行耗时：208ms')
    },
    { type: 'foldEnd', content: foldContent('已完成（1分钟57秒）') },
    {
      type: 'text',
      content: '\n\n已为您生成《员工请假项目计划思维导图》。文件已上传，可用思维导图工具导入。\n\n'
    }
  ];
}

/**
 * 落库后的 multiAnswer。过程文案已经消失，文件是完整对象。
 *
 * @returns 历史模态
 */
function historyPieces(): ModalPiece[] {
  return [
    ...storyPieces(),
    { type: 'File', content: FILE_CONTENT },
    { type: 'recommend', content: RECOMMEND_CONTENT }
  ];
}

/**
 * 文档非流式示例。bo.result 解析后的数组。
 *
 * @returns 模态
 */
function jsonPieces(): ModalPiece[] {
  return [
    {
      type: 'image',
      content: 'https://chatpluginserver.zx.zte.com.cn:28001/intelligent/assets/image/2jwS6S.png'
    },
    { type: 'text', content: '我是UME保障助手' },
    { type: 'recommend', content: '["换个说法"]' },
    {
      type: 'link',
      content:
        'https://i.zte.com.cn/#/space/5ee24480644b42a783e9ee1739c27550/wiki/page/7cd6c5458dc4484ab936a6c2e0ca7123/view',
      name: 'FQA link'
    }
  ];
}

/**
 * 实际返回里的另一条：主题没说清时先反问。
 *
 * @returns 模态
 */
function confirmPieces(): ModalPiece[] {
  return [
    { type: 'foldStart', content: foldContent('任务执行中...') },
    { type: 'foldStart', content: foldContent('思考中...', 'think') },
    {
      type: 'text',
      content: '用户请求生成思维导图，但没有说明主题内容，需要先询问具体主题。\n'
    },
    { type: 'foldEnd', content: foldContent('已深度思考') },
    { type: 'foldEnd', content: foldContent('已完成（4秒）') },
    {
      type: 'text',
      content: '\n\n我需要了解您想要生成什么主题的思维导图。\n\n'
    },
    { type: 'confirmation', content: CONFIRM_CONTENT }
  ];
}

/**
 * 从 result 里取出类型，给历史列表做标签。
 *
 * @param result 模态 JSON 字符串
 * @returns 类型名
 */
function pieceType(result: string): string {
  try {
    const value = JSON.parse(result) as { type?: string };
    return value.type || 'text';
  } catch (error) {
    console.error('[chat-sse] 列表标签解析失败', error);
    return 'text';
  }
}

/**
 * 把 JSON 压成一行短标签。
 *
 * @param result 原文
 * @returns 最多 36 字
 */
function preview(result: string): string {
  const flat = result.replace(/\s+/g, ' ').trim();
  if (flat.length <= 36) {
    return flat;
  }
  return `${flat.slice(0, 36)}…`;
}
