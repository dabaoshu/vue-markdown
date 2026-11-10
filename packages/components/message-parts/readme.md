# message-parts

把一条助手回复折成片段树。调用方先把业务包翻译成 `MessageEvent`，归约器只根据事件改树。渲染读 `parts`，不读 `stack`。

本模块不解析 SSE、不拼半包、也不解析 Markdown。`markdown` 节点的 `text` 是源码，交给 `VueMarkdown` 渲染。

## 入口

从 `@nnnb/markdown` 使用：

```ts
import {
  createMessageDraft,
  reduceMessage,
  reduceMessages
} from '@nnnb/markdown';
import type {
  MessageDraft,
  MessageEvent,
  Part,
  ReducerOptions
} from '@nnnb/markdown';
```

| 函数 | 作用 |
| --- | --- |
| `createMessageDraft()` | 空草稿。`parts` 和 `stack` 都是空数组，`nextId` 从 1 开始 |
| `reduceMessage(draft, event, options?)` | 用一条事件推出下一份草稿。不修改入参 |
| `reduceMessages(events, options?)` | 从空草稿按顺序折叠。等价于对 `reduceMessage` 做 `reduce` |

树没有变化、也没有新 `issue` 时，返回原来的草稿。树有变化，或记了一条 `issue` 时，返回新草稿。

## 草稿

```ts
interface MessageDraft {
  parts: Part[];
  stack: string[];
  nextId: number;
  issues: ReduceIssue[];
}
```

- `parts` 是画面顺序。
- `stack` 是写入游标，从外到内。栈顶那一层的 `children` 才是当前写入点。栈空时写在根上。
- `nextId` 是归约器给正文和叶子过程编号用的。
- `issues` 只追加。坏事件记在这里，`parts` 和 `stack` 保持原样。

## 节点

四种节点用 `kind` 区分。

| kind | 谁分配 id | 阶段 | 能不能往里面写 |
| --- | --- | --- | --- |
| `markdown` | 归约器，`md-N` | `open` 还能追加，`closed` 已经收束 | 不能 |
| `process` | 叶子是 `proc-N`；容器用事件里的 id | `active` 还在进行，`settled` 留下来 | `container: true` 才能写 |
| `tool` | 事件里的 id | `pending`、`running`、`succeeded`、`failed` | 可以。打开时阶段是 `pending`，`input` 从空字符串开始，`error` 是 `null` |
| `block` | 事件里的 id | `open`、`closed` | 只有 `container: true` 才写 |

每种节点都有 `data`。生成节点的事件可以带上它，用来放调用方自己的属性，例如来源、样式或业务 id。归约器不读取、不拷贝这份值。没传时是 `undefined`。

`data` 在生成节点时写入。正文继续追加时，这次事件带了 `data` 也会整包替换：

- `markdown.append` 新开一段时，用这次事件的 `data`。接到已有正文上时，事件带了 `data` 就整包替换，没带则沿用。空文本整条忽略。
- `process.set`、`process.open`、`tool.open` 把事件里的 `data` 记在新节点上。
- `block.open` 的 `data` 是初始值。之后 `block.data` 仍会整包替换它。

结算、关闭、追加参数和 `turn.close` 都保留原来的 `data`。

```ts
reduceMessages([
  { type: 'process.set', text: '正在查看工单', data: { source: 'status' } },
  { type: 'markdown.append', text: '先给结论。', data: { source: 'answer' } },
  { type: 'markdown.append', text: '核对过了。', data: { source: 'checked' } },
  { type: 'tool.open', id: 'call-1', name: 'queryBill', data: { callId: 'call-1' } }
]);
```

第二次追加后，同一段正文的 `data` 换成 `{ source: 'checked' }`。这次不带 `data` 时，仍是 `{ source: 'answer' }`。没传过 `data` 的节点上，这个字段是 `undefined`。

同一棵树里 id 不能重复。调用方占用了 `md-N` 或 `proc-N` 时，归约器把序号往后跳。正文和叶子过程共用这一套序号：先写正文得到 `md-1`，下一条叶子过程是 `proc-2`。

## 写入点

新的正文、叶子过程、工具和 block 都接到当前写入点的末尾。如果末尾有一段 `open` 的正文，接入新节点前会先把它收成 `closed`。

`markdown.append` 是例外：末尾已经是 `open` 的正文时，文字接在同一段上，不新开节点。

过程最多套一层。栈上已经有两层过程时，`process.set` 和 `process.open` 会被拒绝，原因是「过程只能嵌套一层」。工具和 block 不计入这个层数。里层过程里仍然可以写正文和工具。

按 id 修改的事件不看写入点：`tool.input`、`tool.phase`、`block.data`，以及关掉叶子过程、非容器 block。

## 事件

空字符串的 `markdown.append` 和 `tool.input` 直接忽略。`markdown.break` 在末尾没有打开的正文时忽略。`process.remove` 在当前容器没有 `active` 过程时忽略。这些情况不记 `issue`。

### 正文

| 事件 | 效果 |
| --- | --- |
| `markdown.append` | 向当前写入点追加 `text`。末尾是打开的正文就拼接，否则新开一段 `open` 正文。带了 `data` 就写入该节点，继续追加时同样整包替换 |
| `markdown.break` | 把当前写入点末尾那段打开的正文收成 `closed` |

### 过程

`process.settle` 和 `process.remove` 只看当前容器的直接子节点。`settled` 的过程两边都不会动。

| 事件 | 效果 |
| --- | --- |
| `process.set` | 新增一条 `active` 的叶子过程。叶子不进栈。可选 `data` 记在节点上 |
| `process.open` | 新增容器过程，阶段 `active`，并压入栈。`id` 必填且不能重复。可选 `data` 记在节点上 |
| `process.settle` | 把当前容器里全部 `active` 过程标成 `settled`。一条都没有时记 `issue`：「当前容器没有活动过程」 |
| `process.remove` | 删掉当前容器里全部 `active` 过程。`settled` 的留下 |
| `process.close` | 把指定过程收成 `settled`。带了 `text` 就替换标题 |

叶子过程不在栈上，`process.close` 只改那一条，按 id 能找到即可。容器过程必须还在栈上，否则记 `issue`：「过程不在写入栈上」。

要留下过程记录，用 `process.settle` 或 `process.close`。下一条状态再 `process.set`，上一句还在。`process.remove` 用来丢掉还在 `active` 的等待提示。

### 工具

| 事件 | 效果 |
| --- | --- |
| `tool.open` | 打开工具并压入栈。阶段是 `pending`。`id` 必填且不能重复。可选 `data` 记在节点上 |
| `tool.input` | 把 `text` 追加到该工具的 `input`。不解析 JSON，半截参数也可以 |
| `tool.phase` | 改阶段。`failed` 时把 `error` 写成传入值，没传就是空字符串。其它阶段把 `error` 清成 `null` |
| `tool.close` | 离开该工具的写入点。工具必须还在栈上 |

`tool.close` 默认不改阶段。需要把关闭当成成功时，传入 `{ closeImpliesSuccess: true }`：只有这次点名的工具、而且阶段还是 `pending` 或 `running`，才会写成 `succeeded` 并清空 `error`。被顺带弹出的内层工具不改阶段。

### 宿主 block

`block.open` 的 `blockType` 写到节点的 `type`。`container` 省略时是 `false`。

| 事件 | 效果 |
| --- | --- |
| `block.open` | 打开 block。`container: true` 时压入栈。`id` 必填且不能重复。可选 `data` 作为初始数据 |
| `block.data` | 整包替换该 block 的 `data`。库不解释内容 |
| `block.close` | 把阶段标成 `closed` |

非容器 block 不在栈上，关闭只改它自己；已经是 `closed` 时忽略。容器 block 必须还在栈上，否则记 `issue`：「block 不在写入栈上」。

### 整轮

`turn.close` 做三件事：整棵树里打开的正文收成 `closed`，所有 block 标成 `closed`，`stack` 清空。

过程阶段和工具阶段保持原样。还没 `settle` 或 `close` 的过程仍是 `active`，工具仍停留在关闭前的阶段。栈已经空了，之后再对那些容器或工具发 `close` 会记 `issue`。

## 关闭时的弹栈

`process.close`、`tool.close`、容器 block 的 `block.close` 会从栈顶一直弹到目标那一层，含目标自己。每一层都会先收束自己里面打开的正文，然后：

- 容器过程改为 `settled`。只有这次点名的 `process.close` 会换标题。
- block 改为 `closed`。
- 工具离开写入点。阶段规则见上面的 `closeImpliesSuccess`。

## 用法

流式正文。两次追加落在同一个节点上：

```ts
let draft = createMessageDraft();

draft = reduceMessage(draft, { type: 'markdown.append', text: '先' });
draft = reduceMessage(draft, { type: 'markdown.append', text: '给结论。' });
draft = reduceMessage(draft, { type: 'turn.close' });
```

`parts[0]` 是 `{ kind: 'markdown', id: 'md-1', text: '先给结论。', phase: 'closed' }`。

过程要留成记录。先结算再写下一句：

```ts
const draft = reduceMessages([
  { type: 'process.set', text: '正在查看工单' },
  { type: 'process.settle' },
  { type: 'process.set', text: '正在读取附件' },
  { type: 'process.settle' },
  { type: 'markdown.append', text: '两份材料都已核对。' },
  { type: 'turn.close' }
]);
```

根上留下两条 `settled` 的叶子过程，后面是一段已关闭的正文。

等待提示不进最终结果时，在正文到来前发 `process.remove`。它只删除还是 `active` 的过程。

折叠用容器过程。里层可以再开一次过程，里面写正文：

```ts
const draft = reduceMessages([
  { type: 'process.open', id: 'task-1', text: '任务执行中' },
  { type: 'process.open', id: 'think-1', text: '思考中' },
  { type: 'markdown.append', text: '目录里没有相关文档。' },
  { type: 'process.close', id: 'think-1', text: '已深度思考' },
  { type: 'process.close', id: 'task-1', text: '已完成' }
]);
```

`task-1` 是容器，`think-1` 在它的 `children` 里。两次 `close` 之后阶段都是 `settled`，标题换成事件里的 `text`。

工具的阶段和关闭分开。参数可以分多次追加：

```ts
const draft = reduceMessages([
  { type: 'tool.open', id: 'call-1', name: 'queryBill' },
  { type: 'tool.phase', id: 'call-1', phase: 'running' },
  { type: 'tool.input', id: 'call-1', text: '{"billId":' },
  { type: 'tool.input', id: 'call-1', text: '"INC-0142"}' },
  { type: 'markdown.append', text: '查到一条记录。' },
  { type: 'tool.phase', id: 'call-1', phase: 'succeeded' },
  { type: 'tool.close', id: 'call-1' }
]);
```

关闭时若未单独发成功阶段，可以让这一次关闭补上：

```ts
reduceMessages(
  [
    { type: 'tool.open', id: 'call-1', name: 'queryBill' },
    { type: 'tool.close', id: 'call-1' }
  ],
  { closeImpliesSuccess: true }
);
```

这时 `call-1` 的阶段是 `succeeded`。不传这个选项时，阶段仍是 `pending`。

宿主块。预览时先打开并替换数据，完成后再关闭：

```ts
const draft = reduceMessages([
  { type: 'block.open', id: 'img-1', blockType: 'image', data: { preview: true } },
  { type: 'block.data', id: 'img-1', data: { url: 'https://example.com/a.png' } },
  { type: 'block.close', id: 'img-1' }
]);
```

`block.data` 会换掉打开时写入的 `{ preview: true }`。关掉之后节点是 `type: 'image'`、`phase: 'closed'`，`data` 为 `{ url: 'https://example.com/a.png' }`。需要往块里面继续写正文时，打开时加 `container: true`。
