/**
 * 一条助手回复的片段树。
 * 归约器只认识这些节点和事件，不解析业务线协议。
 */

/** 片段 id。markdown 和 process.set 由归约器生成，tool / block / process.open 由事件传入 */
export type PartId = string;

/** 正文段是否还在接收追加 */
export type MarkdownPhase = 'open' | 'closed';

/**
 * 过程文案阶段。
 * active 会被同容器的 process.remove 清掉；settled 会留下来。
 */
export type ProcessPhase = 'active' | 'settled';

/** 工具调用阶段。关闭工具默认不改阶段 */
export type ToolPhase = 'pending' | 'running' | 'succeeded' | 'failed';

/** 一段连续 Markdown 源码 */
export interface MarkdownPart {
  kind: 'markdown';
  id: PartId;
  text: string;
  phase: MarkdownPhase;
  /** 生成时写入的自定义数据。库不解释，后续追加沿用这一份 */
  data: unknown;
}

/**
 * 容器里的一条过程文案。
 * 同一个容器里可以同时有多条。process.set 新增叶子；process.open 新增容器。
 * 容器过程可以成为写入点，里面最多再套一层过程。
 */
export interface ProcessPart {
  kind: 'process';
  id: PartId;
  text: string;
  phase: ProcessPhase;
  /** 为 true 时 children 是写入点 */
  container: boolean;
  children: Part[];
  /** 生成时写入的自定义数据。库不解释 */
  data: unknown;
}

/** 一次工具调用。input 是参数原文，可以是半截 JSON */
export interface ToolPart {
  kind: 'tool';
  id: PartId;
  name: string;
  input: string;
  phase: ToolPhase;
  error: string | null;
  children: Part[];
  /** 生成时写入的自定义数据。库不解释 */
  data: unknown;
}

/**
 * 库不解释的宿主节点。
 * container 为 true 时可以成为写入点，children 由库继续归约。
 * data 在打开时写入，之后由 block.data 整包替换。
 */
export interface BlockPart {
  kind: 'block';
  id: PartId;
  type: string;
  data: unknown;
  phase: 'open' | 'closed';
  container: boolean;
  children: Part[];
}

/** 片段树节点 */
export type Part = MarkdownPart | ProcessPart | ToolPart | BlockPart;

/** 归约器接受的事件。适配器负责把外部包翻译成这些事件 */
export type MessageEvent =
  /**
   * 向当前写入点追加正文。
   * 末尾已是打开的 markdown 则拼接。事件带了 data 就整包替换该节点的 data，没带则沿用。
   * 否则新开一段，把事件里的 data 记在新节点上。空文本忽略，data 也不改。
   */
  | { type: 'markdown.append'; text: string; data?: unknown }
  /** 收束当前写入点末尾仍打开的正文。没有可收束的正文则忽略 */
  | { type: 'markdown.break' }
  /**
   * 在当前容器新增一条 active 叶子过程，并先收束末尾打开的正文。
   * 栈上已有两层过程时拒绝。`data` 原样记在节点上。
   */
  | { type: 'process.set'; text: string; data?: unknown }
  /**
   * 打开容器过程并把它压成写入点。阶段从 active 开始。
   * 栈上已有两层过程时拒绝。id 在整棵树里不能重复。`data` 原样记在节点上。
   */
  | { type: 'process.open'; id: string; text: string; data?: unknown }
  /** 把当前容器里全部 active 过程标为 settled。没有活动过程则记一条 issue */
  | { type: 'process.settle' }
  /** 删掉当前容器里全部 active 过程，settled 的留下。没有活动过程则忽略 */
  | { type: 'process.remove' }
  /**
   * 离开该过程。有 text 时替换标题，阶段写成 settled。
   * 容器必须还在写入栈上，否则记一条 issue。
   * 弹栈时沿途的容器过程改为 settled，block 改为 closed，工具只离开写入点，并收束沿途打开的正文。
   * 叶子过程不在栈上，只改这条叶子。
   */
  | { type: 'process.close'; id: string; text?: string }
  /**
   * 打开一次工具调用并把它压成写入点。
   * 阶段从 pending 开始，id 在整棵树里不能重复。`data` 原样记在节点上。
   */
  | { type: 'tool.open'; id: string; name: string; data?: unknown }
  /** 向指定工具追加参数原文，可以是半截 JSON。空文本忽略 */
  | { type: 'tool.input'; id: string; text: string }
  /** 改指定工具的阶段。phase 为 failed 时写入 error，其它阶段清空 error */
  | { type: 'tool.phase'; id: string; phase: ToolPhase; error?: string }
  /**
   * 离开该工具写入点。工具必须还在写入栈上，否则记一条 issue。
   * 默认不改阶段；`closeImpliesSuccess` 为 true 时，只把这次关闭的工具从 pending / running 写成 succeeded。
   * 被顺带弹出的内层工具不改阶段。容器过程改为 settled，block 改为 closed。
   */
  | { type: 'tool.close'; id: string }
  /**
   * 打开宿主节点。`container` 为 true 时压成写入点。
   * `blockType` 落到节点的 `type`，id 在整棵树里不能重复。
   * `data` 是节点的初始数据，之后仍可由 `block.data` 整包替换。
   */
  | { type: 'block.open'; id: string; blockType: string; container?: boolean; data?: unknown }
  /** 整包替换指定 block 的 data。库不解释内容 */
  | { type: 'block.data'; id: string; data: unknown }
  /**
   * 关闭指定 block。
   * 容器必须还在写入栈上，先弹栈并收束沿途打开的正文，再标为 closed。
   * 非容器不在栈上，只把阶段标为 closed。
   */
  | { type: 'block.close'; id: string }
  /**
   * 收束整轮回复：打开的正文关掉，block 标为 closed，清空写入栈。
   * 不改过程阶段，也不改工具阶段。
   */
  | { type: 'turn.close' };

/** 坏事件记录。树保持原样，只追加这条 */
export interface ReduceIssue {
  event: MessageEvent;
  message: string;
}

/** 一次回复的草稿。stack 是写入游标，渲染不读它 */
export interface MessageDraft {
  parts: Part[];
  stack: PartId[];
  nextId: number;
  issues: ReduceIssue[];
}

/** 归约可选项 */
export interface ReducerOptions {
  /**
   * 为 true 时，tool.close 若阶段仍是 pending 或 running，写成 succeeded。
   * 默认 false，关闭不代表成功。
   */
  closeImpliesSuccess?: boolean;
}
