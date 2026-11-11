import { parseDataCardSource } from './parseDataCard';

const payload = {
  url: 'https://sdp.test.zte.com.cn/zte-dmt-sdp-smartreportui/data.html#/card/noDataCard',
  data: { title: '区域销售额' }
};

/**
 * 断言失败时抛出，方便命令行看到是哪一条。
 *
 * @param name 用例名
 * @param condition 期望为真
 * @returns 无
 */
function assert(name: string, condition: unknown): void {
  if (!condition) {
    throw new Error(`断言失败：${name}`);
  }
}

const content = JSON.stringify(payload);
const packet = {
  chatUuid: '859f429496542ca2d857d0f3e394b7c3',
  finishReason: '',
  status: 0,
  result: JSON.stringify({ type: 'dataCard', status: 0, content })
};

const complete = parseDataCardSource(packet);
assert('完整包能取出 url', complete.url === payload.url);
assert('完整包带上 data', (complete.data as { title?: string }).title === '区域销售额');
assert('完整包 status 0', complete.status === 0 && complete.visible && !complete.error);

const fromContent = parseDataCardSource(content);
assert('直接传 content 字符串', !fromContent.error && fromContent.url === payload.url);

const fromObject = parseDataCardSource(payload);
assert('直接传 { url, data }', !fromObject.error && fromObject.url === payload.url);

const fromBlock = parseDataCardSource({ type: 'dataCard', status: 0, content });
assert('直接传模态块', !fromBlock.error && fromBlock.url === payload.url);

const cut = Math.floor(content.length / 2);
const partial = parseDataCardSource([
  {
    status: 2,
    chatUuid: 'a',
    finishReason: '',
    result: JSON.stringify({ type: 'dataCard', content: content.slice(0, cut) })
  }
]);
assert('status 2 不展示', partial.visible === false && partial.url === null && partial.error === null);

const assembled = parseDataCardSource([
  {
    status: 2,
    chatUuid: 'a',
    finishReason: '',
    result: JSON.stringify({ type: 'dataCard', content: content.slice(0, cut) })
  },
  {
    status: 1,
    chatUuid: 'a',
    finishReason: '',
    result: JSON.stringify({ type: 'dataCard', content: content.slice(cut) })
  }
]);
assert('分包拼回 url', assembled.status === 1 && !assembled.error && assembled.url === payload.url);

const waiting = parseDataCardSource([
  {
    status: 3,
    chatUuid: 'a',
    finishReason: '',
    result: JSON.stringify({ type: 'dataCard', content: content.slice(0, cut) })
  }
]);
assert('status 3 半包不算失败', waiting.visible && waiting.url === null && waiting.error === null);

const broken = parseDataCardSource({ type: 'dataCard', content: '{"url":' });
assert('残缺 content 报错', Boolean(broken.error));

const otherType = parseDataCardSource({ type: 'echarts', content: '{}' });
assert('其它类型拒绝', otherType.error === '当前类型不是 dataCard');

const response = parseDataCardSource({
  code: { code: '0000' },
  bo: {
    result: JSON.stringify([
      { type: 'text', content: '说明' },
      { type: 'dataCard', content }
    ])
  }
});
assert('非流式响应跳过文本块', !response.error && response.url === payload.url);

const sse = parseDataCardSource(`data: ${JSON.stringify(packet)}\n`);
assert('SSE 文本', !sse.error && sse.url === payload.url);

const localPath = parseDataCardSource({ url: '/data-card-child', data: {} });
assert('站内路径允许', !localPath.error && localPath.url === '/data-card-child');

const scriptUrl = parseDataCardSource({ url: 'javascript:alert(1)', data: {} });
assert('脚本地址拒绝', Boolean(scriptUrl.error) && scriptUrl.url === null);

console.log('parseDataCard checks passed');
