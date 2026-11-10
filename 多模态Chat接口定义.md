# 多模态 AI 能力（多模态 Chat 接口定义）

原文：<https://i.zte.com.cn/index/ispace/#/space/ef65fd6220044250bb9f1088f1d2cda0/wiki/page/1b47ec71e9f04f7eaf8c41aecca65df4/view?useNewPath=true>

本文由接口 PDF 整理。原文示例里有少量 JSON 不完整或字段说明与示例不一致的地方，文中用「原文注意」标出。

---

## 1. 接口说明

插件侧实现多模态 Chat。调用方通过 Header 传鉴权信息，Body 传话题、提问和历史；响应分 SSE 流式和 JSON 非流式两种。

### 1.1 获取示例

流式示例：

```bash
curl --location --request POST \
  'https://icenter-systest.test.zte.com.cn/zte-icenter-igpt-platform/test/multi_stream' \
  --header 'X-Auth-Value: 测试环境token' \
  --header 'X-Emp-No: 工号' \
  --header 'X-Lang-Id: zh_CN'
```

非流式示例：

```bash
curl --location --request POST \
  'https://icenter-systest.test.zte.com.cn/zte-icenter-igpt-platform/test/multi_json' \
  --header 'X-Auth-Value: 测试环境token' \
  --header 'X-Emp-No: 工号' \
  --header 'X-Lang-Id: zh_CN'
```

### 1.2 请求体示例

`text` 是当前纯文本提问，`history` 是纯文本历史，`multiText` 是当前这一轮的多模态提问，`multiMessages` 是多模态历史。

```json
{
  "chatUuid": "859f429496542ca2d857d0f3e394b7c3",
  "source": "iGPT",
  "keep": true,
  "stream": true,
  "model": "",
  "text": "你好",
  "history": [
    {
      "role": "user",
      "content": "Who won the world series in 2020?",
      "time": 1700205493024
    },
    {
      "role": "assistant",
      "content": "The Los Angeles Dodgers won the World Series in 2020.",
      "time": 1700205493024
    }
  ],
  "multiMessages": [
    {
      "role": "user",
      "content": [
        "{\"content\":\"测试\",\"type\":\"text\"}"
      ],
      "time": 12345611212
    },
    {
      "role": "assistant",
      "content": [
        "{\"content\":\"请问您需要测试什么？\",\"type\":\"text\"}"
      ],
      "time": 12345611212
    },
    {
      "role": "user",
      "content": [
        "{\"content\":\"测试图片\",\"type\":\"text\"}",
        "{\"content\":\"https://upload.wikimedia.org/ture-boardwalk.jpg\",\"type\":\"image\"}"
      ],
      "time": 123456157446
    }
  ],
  "multiText": [
    {
      "type": "text",
      "content": "问题描述",
      "status": 1,
      "name": "问题名称"
    },
    {
      "type": "File",
      "content": "{\"fileKey\":\"file123\",\"fileName\":\"document.pdf\",\"fileSize\":1024000,\"downloadUrl\":\"https://idrive.test.zte.com.cn/zte-km-cloududm-clouddisk/objects/downloadByToken/ICENTER_IGPT/11ff1181-95a4-47a5-9d44-1199ca94753c\",\"systemDownloadUrl\":\"\"}",
      "status": 1,
      "name": "文档分析"
    }
  ]
}
```

`multiMessages[].content` 的每一项是 **JSON 字符串**，解析后才是 `{ content, type }`。`multiText[].content` 在文件场景下也是 JSON 字符串。

群聊请求在上面的字段之外，还有一组群聊专用字段（原文用黄色标记）：

```json
{
  "chatUuid": "859f429496542ca2d857d0f3e394b7c3",
  "topicId": 5578,
  "msgId": 123456,
  "source": "iGPT",
  "keep": true,
  "stream": true,
  "text": "1+1等于几",
  "model": "",
  "digitalEmpNo": "0668800173",
  "groupId": "sip:p1_20250902083159892427@gm.zte.com.cn",
  "senderCName": "xxx",
  "icMessageID": "AS102591782026010511082956140",
  "history": []
}
```

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `topicId` | long | 话题唯一标识，不会变化 |
| `msgId` | long | 消息唯一标识 |
| `digitalEmpNo` | string | 数字员工工号 |
| `groupId` | string | 群聊 id |
| `senderCName` | string | 提问人姓名 |
| `icMessageID` | string | iCenter 消息 ID，可用于群聊回复 |

`chatUuid` 若在出参里被修改，下一次请求要改用新的 `chatUuid`。原文在 `history` 之后还有一段「群聊历史记录（引用某条消息并 @ 数字员工）」，字段名在 PDF 里被版式打断，没有保留下来。

### 1.3 响应示例

流式响应头：`Content-Type: text/event-stream;charset=UTF-8`

`result` 本身是字符串。多模态时，这个字符串再解析成一个对象。下面是一张图片 URL 被拆成 3 个包的例子：`status=2` 表示还在传，`status=1` 表示这一模态传完。

```text
data: {"chatUuid":"859f429496542ca2d857d0f3e394b7c3","finishReason":"","status":2,"result":"{\"content\":\"https://icenterapi.zte.com.cn/\",\"type\":\"image\",\"name\":\"这是一张图片\",\"height\":50,\"width\":40}"}

data: {"chatUuid":"859f429496542ca2d857d0f3e394b7c3","finishReason":"","status":2,"result":"{\"content\":\"group1/M04/B9/9D\",\"type\":\"image\"}"}

data: {"chatUuid":"859f429496542ca2d857d0f3e394b7c3","finishReason":"","status":1,"result":"{\"content\":\"/CjYTPWTxc-OANAN5AAEQ_9ZQhQo141.png\",\"type\":\"image\"}"}
```

拼出来的图片地址是：

`https://icenterapi.zte.com.cn/group1/M04/B9/9D/CjYTPWTxc-OANAN5AAEQ_9ZQhQo141.png`

非流式响应头：`Content-Type: application/json;charset=UTF-8`

`bo.result` 同样是字符串，内容是多模态对象数组的 JSON。

```json
{
  "code": {
    "code": "0000",
    "msgId": "RetCode.Success",
    "msg": "操作成功"
  },
  "bo": {
    "chatUuid": "12345879",
    "result": "[{\"content\":\"https://chatpluginserver.zx.zte.com.cn:28001/intelligent/assets/image/2jwS6S.png\",\"type\":\"image\"},{\"content\":\"我是UME保障助手\",\"type\":\"text\"},{\"content\":\"[\\\"换个说法\\\"]\",\"type\":\"recommend\"},{\"content\":\"https://i.zte.com.cn/#/space/5ee24480644b42a783e9ee1739c27550/wiki/page/7cd6c5458dc4484ab936a6c2e0ca7123/view\",\"type\":\"link\",\"name\":\"FQA link\"}]"
  },
  "other": {}
}
```

`bo.result` 解析后等价于：

```json
[
  {
    "content": "https://chatpluginserver.zx.zte.com.cn:28001/intelligent/assets/image/2jwS6S.png",
    "type": "image"
  },
  {
    "content": "我是UME保障助手",
    "type": "text"
  },
  {
    "content": "[\"换个说法\"]",
    "type": "recommend"
  },
  {
    "content": "https://i.zte.com.cn/#/space/5ee24480644b42a783e9ee1739c27550/wiki/page/7cd6c5458dc4484ab936a6c2e0ca7123/view",
    "type": "link",
    "name": "FQA link"
  }
]
```

### 1.4 接口要求

无论是否流式，**20 秒内必须有返回**。超时后前端 toast：

> 抱歉，第三方 AI 接口超时，请稍后再试

---

## 2. 入参

### 2.1 Body 字段

| 名称 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `chatUuid` | string | 是 | 话题唯一标识，32 位小写英文和数字 |
| `source` | string | 是 | 请求来源，固定标识 `iGPT` |
| `text` | string | 是 | 用户提问。纯文本问题走这个字段 |
| `stream` | boolean | 否 | 是否流式返回，默认 `true` |
| `keep` | boolean | 否 | 是否保持上下文，默认是 |
| `model` | string | 否 | 模型选择 |
| `history` | `ChatHistoryEntity[]` | 否 | 纯文本历史。上下文条数配置为 0 时为空。纯文本插件用这个字段 |
| `multiMessages` | `Message[]` | 否 | 多模态问答历史。按时间升序，**最后一条的 `role` 必须是 `user`**，表示用户最新一次提问 |
| `multiText` | object[] | 否 | 当前这一轮的多模态问题，元素结构见第 3 节数据类型 |

`text`、`history`、`multiText` 的分工：

- `text`：当前用户问题的纯文本。
- `history`：之前的纯文本轮次，元素是 `{ role, content, time }`，`content` 是普通字符串。
- `multiText`：当前问题里的多模态片段（文字、文件等），元素带 `type`。文件内容不放在 `text` 里，放在 `multiText` 中 `type=File` 的项。
- `multiMessages`：跨轮次的多模态记录。和 `history` 二选一使用：纯文本插件用 `history`，多模态插件用 `multiMessages`。

### 2.2 `history`：`ChatHistoryEntity`

| 名称 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `role` | string | 是 | `user` 用户，`assistant` 对话助手 |
| `content` | string | 否 | 对话内容，纯文本 |
| `time` | long | 是 | 时间戳 |

### 2.3 `multiMessages`：`Message`

| 名称 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `role` | string | 是 | `user` 或 `assistant` |
| `content` | array | 是 | 对话内容体。每一项是 JSON 字符串，里面再含 `content`、`type` |
| `time` | long | 是 | 时间戳 |

`content` 数组元素（解析 JSON 字符串之后）：

| 名称 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `content` | string | 否 | 对话内容，格式见第 3 节 |
| `type` | string | 是 | 对话类型，见第 3 节 |

### 2.4 `multiText` 元素

原文写「字段详情见数据类型」。请求示例里每一项至少包含：

| 名称 | 类型 | 说明 |
| --- | --- | --- |
| `type` | string | 模态类型，如 `text`、`File` |
| `content` | string | 展示内容。`text` 时是正文；`File` 时是文件信息的 JSON 字符串 |
| `status` | number | 示例值为 `1` |
| `name` | string | 问题名称，如「问题名称」「文档分析」 |

`File` 的 `content` 解析后：

| 名称 | 说明 |
| --- | --- |
| `fileKey` | 文件标识 |
| `fileName` | 文件名 |
| `fileSize` | 文件大小，单位字节 |
| `downloadUrl` | 下载地址 |
| `systemDownloadUrl` | 系统下载地址，示例为空字符串 |

---

## 3. 出参

流式时每个 SSE 包是一个 JSON。非流式时业务数据在 `bo` 里，`bo.result` 是多模态数组的 JSON 字符串。

| 参数 | 类型 | 取值 | 说明 |
| --- | --- | --- | --- |
| `finishReason` | string | `stop` 表示结束对话 | 结束原因 |
| `chatUuid` | string |  | 消息 id。同一条消息的多个分包使用同一个 id |
| `result` | string | 单个包最大 1024 字符，超出要拆包 | 见下方 |
| `status` | number | 不填默认 `0` | 传输状态，见下方 |

`result`：

- `type` 为空：纯文本大模型输出，`result` 就是文本。
- `type` 非空：多模态输出。`result` 是**一个对象的 JSON 字符串**，对象格式见第 4 节。

### 3.1 `status`

| 值 | 含义 |
| --- | --- |
| `0` | 完整。一条数据就是一个完整模态 |
| `1` | 传输完成。拆包时的最后一个包 |
| `2` | 传输中，不显示 |
| `3` | 传输中，显示 |

规则：

1. 普通文本不拆包，`status` 为 `0`。
2. 其他模态不拆包时，`status` 为 `0`。
3. 其他模态拆包时，中间包 `status` 为 `2` 或 `3`，最后一包 `status` 为 `1`。
4. **只拆 `content`，不拆 `type`。** 先把对象转成字符串，再切 `content` 字符串。
5. `status` 为 `2` 或 `3` 时要等待，直到收到 `status=1`，才能开始下一种模态。
6. 拆包时，**第一个包要把除 `content` 以外的字段给全**（`type`、`name`、`width`、`height` 等）。后续包可以省略非必填字段，只继续拼接 `content`。

不拆包：

```json
{
  "chatUuid": "859f429496542ca2d857d0f3e394b7c3",
  "finishReason": "",
  "status": 0,
  "result": "{\"content\":\"https://icenterapi.zte.com.cn/group1/M04/B9/9D/CjYTPWTxc-OANAN5AAEQ_9ZQhQo141.png\",\"type\":\"image\",\"name\":\"这是一张图片\",\"height\":50,\"width\":40}"
}
```

---

## 4. 数据类型

两种通用约定：

1. `content` 和 `type` 必填。`content` 是前端展示给用户的内容，字段形态由 `type` 决定。
2. 不带 `type` 时，前端按 `text` 处理。`text` 会做 URL 跳转，并按 Markdown 渲染，输出需要符合 Markdown。

### 4.1 `text` 纯文本

上线：2024-01-20

```json
{
  "content": "2023年MWC上海世界移动通信大会中移重保",
  "type": "text"
}
```

Markdown 也使用 `type=text`，`content` 是 Markdown 源码。原文有一段表格示例，版式在 PDF 中被拆散，没有保留完整源码。

### 4.2 `link` 超链接

上线：2024-01-20。原文不推荐，建议改用 Markdown 链接语法。

```json
{
  "content": "http//xx/assets/image/aau.jpg",
  "type": "link",
  "name": "aau实例页面"
}
```

- `name` 非必填。
- URL 必须是静态资源的完整地址。

原文注意：字段说明写「`content` 是包含 `url`、`name` 的 JSON 字符串」，示例却是 `content` 为 URL、`name` 为同级字段。实现时以示例为准更稳妥，对接前需要和平台确认。

### 4.3 `image` 图片

上线：2024-01-20。原文不推荐，建议改用 Markdown 图片语法。支持 `*.jpg`、`*.jpeg`、`*.png`。

```json
{
  "content": "http//xx/assets/image/aau.jpg",
  "type": "image",
  "name": "aau实例页面",
  "width": 40,
  "height": 50
}
```

- `name`、`width`、`height` 非必填。
- 不填宽高时按原图展示；原图超过 iGPT 高保真尺寸时等比缩放。
- 路径必须是静态资源完整 URL，只支持 `http` / `https`，不支持 `data:`。
- 小于等于 5MB 展示原图；大于 5MB 先压缩到 5MB 以内再展示。

原文注意：字段说明写「`content` 是含 `title`、`url` 的 JSON 字符串」，示例里 `content` 直接是图片 URL。

### 4.4 `recommend` 推荐问

上线：2024-01-20。`content` 是字符串数组的 JSON 字符串。

```json
{
  "content": "[\"人工智能\", \"机器学习\", \"碳中和\"]",
  "type": "recommend"
}
```

- 最多 3 条，多出的丢弃。
- 单条最多 100 字，超出丢弃。
- 建议放在 `DONE` 的前一个输出。

### 4.5 `echarts` 图表

上线：2024-02-03。`content` 是 ECharts 配置的 JSON 字符串。交互定义见：<https://i.zte.com.cn/#/space/ca5060c4493c472c9911c15e62973c42/wiki/page/8239d8b395b64201b706f799eaada4e6/view>

```json
{
  "type": "echarts",
  "content": "{\"option\":{\"title\":{\"text\":\"Stacked Line\"},\"legend\":{\"data\":[\"Email\",\"Union Ads\",\"Video Ads\",\"Direct\",\"Search Engine\"]},\"grid\":{\"left\":\"3%\",\"right\":\"4%\",\"bottom\":\"3%\",\"containLabel\":true},\"toolbox\":{\"feature\":{\"saveAsImage\":{}}},\"xAxis\":{\"type\":\"category\",\"boundaryGap\":false,\"data\":[\"Mon\",\"Tue\",\"Wed\",\"Thu\",\"Fri\",\"Sat\",\"Sun\"]},\"yAxis\":{\"type\":\"value\"},\"series\":[{\"name\":\"Email\",\"type\":\"line\",\"stack\":\"Total\",\"data\":[120,132,101,134,90,230,210]}]}}"
}
```

原文注意：PDF 里的 option 示例被截断，`xAxis` 没有写全，`data` 直接挂在了错误的层级。上面按常见 ECharts 折线图把结构补圆，系列数据仍用原文数字。

### 4.6 `askMore` 反问

`content` 是问题数组的 JSON 字符串。未指定 `pluginId` 时，由当前这条回答对应的 AI 能力来回答。

```json
{
  "type": "askMore",
  "content": "[{\"pluginId\":95,\"question\":\"出师表全文\"},{\"question\":\"2024年4月公司客户拓展活动类型分布\"}]"
}
```

### 4.7 `process` 生成过程

上线：2024-12-14。答案出来之前，用过程文案降低等待焦虑。

```json
{
  "type": "process",
  "content": "思考中，请稍后"
}
```

- 第一个过程文案显示在聊天气泡里。
- 后续过程包到达时，替换上一个过程文案。
- 真正的答案到达后，过程文案全部消失，只显示答案。
- 第一个过程包和真正答案之间最多间隔 60 秒，否则断开连接。

### 4.8 `icon` 图标

上线：2025-01-18。尺寸由业务方指定，没有默认值。

```json
{
  "type": "icon",
  "content": "https://icenter-fdfstest.test.zte.com.cn/group1/M01/3A/F3/CjaNi2ZhRhOAUehzAAAZOr2ud34783.png",
  "status": 0,
  "width": 20,
  "height": 20
}
```

- 出现在标题中时，必须和标题文本一起放在 `##` 里。
- 可以放在纯文本或 Markdown 的前、中、后。表格内不支持。未说明的位置都不支持。
- 不能点击放大，查看大图左右滑动时也不会滑到这个图标。

### 4.9 `video` 视频

上线：2024-12-14。`content` 是视频数组的 JSON 字符串，最多 50 个。

| 字段 | 说明 |
| --- | --- |
| `title` | 标题 |
| `cover` | 封面 |
| `source_url` | Web 端播放地址 |
| `source_mobile_url` | 移动端播放地址 |

```json
{
  "type": "video",
  "content": "[{\"title\":\"标题\",\"cover\":\"封面\",\"source_url\":\"视频链接【用于web端播放】\",\"source_mobile_url\":\"视频链接【用于移动端播放】\"}]"
}
```

原文注意：PDF 示例在 `title` 和 `cover` 之间少了逗号，上面已补上。

### 4.10 `foldStart` / `foldEnd` 折叠块

普通折叠块上线：2025-02-24。执行过程折叠块上线：2026-04-30。

普通折叠块不支持多层嵌套。执行过程折叠块可以嵌套在普通折叠块里，差别只是 `foldStart.content` 多一个 `foldStyle: "button"`。

`foldStart` 与 `foldEnd` 之间的内容是折叠区。折叠协议不会进入上下文。`content` 必须是 JSON 字符串。

普通折叠：

```json
{ "type": "foldStart", "content": "{\"iconUrl\":\"https://icenterapi.zte.com.cn/group3/M04/89/DD/CimMFme4RvGAWzfQAAAElBnpDN8246.png\",\"content\":\"思考中...\"}" }
```

```json
{ "type": "foldEnd", "content": "{\"expanded\":true,\"content\":\"已深度思考（用时14秒）\"}" }
```

执行过程折叠（仅 `foldStart` 不同）：

```json
{ "type": "foldStart", "content": "{\"iconUrl\":\"https://icenterapi.zte.com.cn/group3/M04/89/DD/CimMFme4RvGAWzfQAAAElBnpDN8246.png\",\"content\":\"思考中...\",\"foldStyle\":\"button\"}" }
```

| 位置 | 字段 | 说明 |
| --- | --- | --- |
| `foldStart` | `iconUrl` | 折叠图标 |
| `foldStart` | `content` | 折叠标题 |
| `foldStart` | `foldStyle` | 传 `"button"` 时为执行过程折叠块 |
| `foldEnd` | `expanded` | 是否展开 |
| `foldEnd` | `content` | 折叠标题，会覆盖 `foldStart` 的标题 |

### 4.11 `hidden` 隐藏

上线：2025-03-09。前端不展示，实时会话和聊天记录里都看不到。内容会放进上下文，传给插件和意图识别，用于多轮对话。

```json
{
  "content": "2023年MWC上海世界移动通信大会中移重保",
  "type": "hidden"
}
```

### 4.12 `slice` 角标

`content` 是角标文案，例如 `"1"`。点击行为放在 `redirect`，结构见第 5 节。原文示例的 `redirect` 是多层转义后的 `alert`，弹层 `contents` 里可以再嵌 `text` 和 `redirect`。

```json
{
  "type": "slice",
  "status": 0,
  "content": "1",
  "redirect": "{\"alert\":\"{\\\"title\\\":\\\"知识切片详情\\\",\\\"contents\\\":\\\"[]\\\"}\"}"
}
```

### 4.13 `button` 操作按钮

`content` 是按钮数组的 JSON 字符串。

```json
{
  "type": "button",
  "status": 0,
  "content": "[{\"icon\":\"https://idrive.test.zte.com.cn/zte-km-cloududm-clouddisk/static/objects/download/ICENTER_IGPT/2ecab2e2-3831-4c73-acca-e47719aad48b\",\"isLevitation\":true,\"name\":\"选择模板\",\"nameEn\":\"Select a template\",\"redirect\":\"{\\\"url\\\":\\\"https://idrive.test.zte.com.cn/zte-icenter-doc-aiui/pptPreview/?mode=choose\\\"}\",\"tips\":\"该功能暂不支持移动端，请前往“兴小助”电脑端进行PPT文档的制作\",\"tipsEn\":\"This function does not support the mobile terminal for the time being, please go to the \\\"Xing Xiaozhu\\\" computer to make PPT documents\"}]"
}
```

按钮字段：

| 字段 | 说明 |
| --- | --- |
| `icon` | 图标地址 |
| `isLevitation` | 是否悬浮 |
| `name` / `nameEn` | 中英文名称 |
| `redirect` | 跳转，见第 5 节。`url` 给 PC 读，`h5` / `rn` / `native` 给移动端读 |
| `tips` / `tipsEn` | 当前端没有可解析的跳转字段时弹出的提示 |

### 4.14 `slices` 溯源集合

`content` 是 JSON 字符串。`results` 还要再解析一次，是资料数组的 JSON 字符串。

| 字段 | 说明 |
| --- | --- |
| `title` / `titleEn` | 入口标题，如「7篇资料」 |
| `alertTitle` / `alertTitleEn` | 列表弹窗标题 |
| `results` | 资料数组的 JSON 字符串 |

每条资料：

| 字段 | 说明 |
| --- | --- |
| `sortNo` | 序号 |
| `sourceLogo` | 来源图标 |
| `sourceName` | 来源名称 |
| `title` | 标题 |
| `summary` | 摘要 |
| `redirect` | 跳转。链接跳转填 `h5` / `url`；弹窗跳转填 `alert` |

链接跳转时，`results` 中一项的形态：

```json
{
  "sortNo": "1",
  "sourceLogo": "https://www.xxxx.png",
  "sourceName": "中兴百科",
  "title": "中兴通讯合规课程",
  "summary": "中兴通讯合规课程",
  "redirect": "{\"h5\":\"https://www.baidu.com\",\"url\":\"https://www.baidu.com\"}"
}
```

弹窗跳转时，`redirect` 改为 `alert`，`alert.contents` 是可展示的 Markdown 片段数组，元素同样是 `{ type, status, content }`。

### 4.15 `sourceSlice` 溯源来源

```json
{
  "type": "sourceSlice",
  "status": 0,
  "content": "{\"sortNo\":\"1\",\"sourceLogo\":\"https://www.xxxx.png\",\"sourceName\":\"中兴百科\",\"title\":\"中兴通讯合规课程\",\"summary\":\"中兴通讯合规课程\"}",
  "redirect": "跳转事件"
}
```

原文注意：示例 `content` 的 JSON 在 `summary` 后多了一个逗号，上面已去掉。`redirect` 在示例里只写了「跳转事件」，具体结构见第 5 节。

### 4.16 `dataCard` 数据卡片

卡片界面由业务方实现，iGPT 前端用 URL 加载。使用说明：<https://i.zte.com.cn/#/shared/ef65fd6220044250bb9f1088f1d2cda0/wiki/page/adbdffa8895a46128ad43ec008f79833/view>

```json
{
  "type": "dataCard",
  "status": 0,
  "content": "{\"url\":\"https://sdp.test.zte.com.cn/zte-dmt-sdp-smartreportui/data.html#/card/noDataCard\",\"data\":{}}"
}
```

### 4.17 `File` 已完成文件

```json
{
  "type": "File",
  "content": "{\"fileName\":\"2023年MWC上海世界移动通信大会中移重保.txt\",\"fileKey\":\"***\",\"fileSize\":2137647,\"security\":\"PUBLIC\",\"downloadUrl\":\"https://idrive.test.zte.com.cn/zte-km-cloududm-clouddisk/objects/downloadByToken/ICENTER_IGPT/11ff1181-95a4-47a5-9d44-1199ca94753c\",\"remark\":{}}"
}
```

| 字段 | 说明 |
| --- | --- |
| `fileName` | 文件名。原文又写「content 是文件标题」，和示例不一致，示例以本字段为文件名 |
| `fileKey` | 存到 iGPT 租户下的文件标识 |
| `fileSize` | 文件大小，单位字节 |
| `security` | 密级，示例为 `PUBLIC` |
| `downloadUrl` | 下载地址 |
| `remark` | 扩展信息，可能包含翻译源文件，用于对照 |

### 4.18 `UndoneFile` 未完成文件

当前时间与聊天时间相差 60 分钟，视为翻译失败。`status=3` 表示未完成但仍显示。`taskId` 是进行中任务的主键，用于轮询。`remark` 里包含轮询 URL 和解析百分比。后台可配置解析地址，解析过程会实时拉进度。

```json
{
  "type": "UndoneFile",
  "status": 3,
  "content": "{\"taskID\":\"\",\"fileName\":\"2023年MWC上海世界移动通信大会中移重保.txt\",\"security\":\"***\"}"
}
```

原文注意：说明里写的是 `taskId`，示例字段名是 `taskID`。

---

## 5. `redirect` 跳转

`text`、`slice`、`sourceSlice`、`slices` 数组元素、`button` 支持 `redirect`。

| 字段 | 类型 | 目标端 | 说明 |
| --- | --- | --- | --- |
| `url` | string | PC / Web | 跳转链接 |
| `h5` | string | App | 交给移动框架。URL 在白名单内打开内部 H5 容器，否则打开外部浏览器 |
| `alert` | JSON 字符串 | PC / Web / App | 弹层展示 Markdown。含 `title` 和 `contents` |
| `rn` | JSON 字符串 | App | 打开 RN 应用 |
| `native` | JSON 字符串 | App | 原文有字段，没有给出示例 |
| `download` | JSON 字符串 | PC / Web | 下载文件，含 `downloadUrl`、`fileName` |

`alert` 的形态：

```json
{
  "alert": "{\"title\":\"引文详情\",\"contents\":\"[{\\\"type\\\":\\\"text\\\",\\\"status\\\":0,\\\"content\\\":\\\"出口管制合规全员应知应会-2024.md\\\"},{\\\"type\\\":\\\"text\\\",\\\"status\\\":0,\\\"content\\\":\\\"Markdown源码\\\"}]\"}"
}
```

`rn` 的形态：

```json
{
  "content": "详情",
  "status": 2,
  "type": "h1",
  "redirect": "{\"rn\":{\"launchParams\":{\"appId\":\"A05470\",\"appName\":\"iCRM\",\"appNameEn\":\"iCRM\",\"componentName\":\"com.zte.customermanager\",\"iconUrl\":\"https://static-mdm.zte.com.cn/emp_file/group1/M03/C2/60/CjYTPWRIlTeAD5jDAACtl4nMjYk604.png\",\"offline\":false,\"sceneCode\":\"summarizeBarcaExpo\"},\"multiModule\":true,\"paramKey\":\"appData\",\"paramValue\":\"{\\\"params\\\":{\\\"dataBody\\\":{\\\"actTitle\\\":\\\"会议纪要关联日程0203-001\\\",\\\"id\\\":\\\"1468172372843409408\\\",\\\"scheduleSummaryRowId\\\":\\\"日程会议纪要ID\\\"},\\\"type\\\":\\\"activitySummary\\\"}}\"}}"
}
```

`download` 的形态：

```json
{
  "downloadUrl": "https://idrive.test.zte.com.cn/zte-km-cloududm-clouddisk/static/objects/download/ICENTER_IGPT/2ecab2e2-3831-4c73-acca-e47719aad48b",
  "fileName": "xxxx.png"
}
```

---

## 6. 返回码

1. 所有错误都用非流式 JSON 返回，即使请求是流式。
2. 接口超过 20 秒无返回时，前端 toast：抱歉，第三方 AI 接口超时，请稍后再试。

| code | 说明 | 前端表现 | 适用场景 |
| --- | --- | --- | --- |
| `0000` | 成功 |  |  |
| `0002` | 鉴权失败 | 跳转 UAC 重新拉取 token | UAC 鉴权失败。`msg` 可以不填。iGPT 会重新拉取 token 再传给插件 |
| `0003` | 没有权限 | `msg` 展示在聊天气泡中 | 用户对当前数据或知识没有权限。示例文案：很抱歉，您没有该数据的访问权限，请试试以下问题 |
| `0004` | 参数错误 | `msg` 用 toast 提示 | 插件上架后改了参数，且没有按本规范修改。示例文案：很抱歉，该插件参数好像不对，暂时没法提供服务，请将问题返回给插件作者 |
| `0005` | 业务问题 | `msg` 展示在聊天气泡中 | 插件内部步骤失败、程序出错、超时。也用于敏感词：用户问题含敏感词时拒绝回答 |
| `0006` | 警告提示 | `msg` 用 toast 提示 | 原文未给场景说明 |

错误示例：

```json
{
  "bo": {},
  "code": {
    "code": "0005",
    "msg": "很抱歉，我不能支持或鼓励任何形式的暴恐问题解答。",
    "msgId": "RetCode.chatError"
  }
}
```

`0005` 的两类文案：

- 服务异常：真的很抱歉，我的服务好像遇到了问题，请稍后再试吧
- 敏感词：抱歉，您的问题中包含了「XXX」敏感词，我拒绝回答该问题
