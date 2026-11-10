/**
 * 把输入框状态收成业务对话入参。
 * 插件协议里的 multiText 在这个接口上叫 multiQuestion。
 */
import type { ComposerChip, ComposerFile } from './components/messageInput';

/** multiQuestion 的一项。content 为正文，或再解析一次的 JSON 字符串。 */
export interface ChatQuestionPart {
  type: string;
  content: string;
  status: 0;
}

/** additionalBody.fileList 的一项。fileId 与 File.fileKey 相同。 */
export interface ChatFileRef {
  fileType: 'file';
  fileId: string;
  fileName: string;
}

/** 业务鉴权头。票据由页面传入，这里不写死。 */
export interface ChatAdditionalHeader {
  platform?: string;
  source?: string;
  type?: string;
  origin?: string;
  ticket?: string;
  authType?: string;
  zone?: string;
}

/** 业务对话接口的请求体。 */
export interface ChatRequest {
  chatId: string;
  isFirstMessage: '0' | '1';
  question: string;
  topicId: string;
  questionType: 'manual';
  chatMode: 'default';
  multiQuestion: ChatQuestionPart[];
  appId: number;
  isDeepThinking: boolean;
  isWebSearch: boolean;
  modelName: string;
  additionalBody: {
    fileList: ChatFileRef[];
    mode: 'expert';
    terminal: 'web';
  };
  pluginExecutionType: 1;
  agentId: string;
  additionalHeader: ChatAdditionalHeader;
  promptType: 'agent';
}

/** 组请求时能拿到的输入框和会话状态。 */
export interface ChatRequestInput {
  chatId: string;
  /** 已有轮次。为 0 时 isFirstMessage 为 "1"。 */
  turns: number;
  draft: string;
  chips: readonly ComposerChip[];
  files: readonly ComposerFile[];
  networkOn: boolean;
  askReason: '快速' | '思考';
  modelName: string;
  /** 没有 @智能体时传 "0"。 */
  agentId: string;
  appId?: number;
  header?: ChatAdditionalHeader;
}

/**
 * 知识库芯片收成协议里的 content 字符串。
 * @param chip 知识库芯片
 */
function kbaseContent(chip: ComposerChip): string {
  const source = chip.knowledge ?? {};
  return JSON.stringify({
    createTime: source.createTime ?? '',
    createUserName: source.createUserName ?? '',
    id: source.id ?? chip.id,
    intro: source.intro ?? '',
    labelName: source.labelName ?? '',
    name: source.name ?? chip.label
  });
}

/**
 * 技能芯片收成协议里的 content 字符串。
 * @param chip 技能芯片
 */
function skillContent(chip: ComposerChip): string {
  const source = chip.skill ?? {};
  const name = source.skillName ?? chip.label;
  return JSON.stringify({
    skillName: name,
    packageName: source.packageName ?? name,
    source: source.source ?? 'NW',
    skillNameEn: source.skillNameEn ?? name
  });
}

/**
 * 芯片按类型收成 multiQuestion 的一项。
 * @param chip 知识库或技能
 */
function chipPart(chip: ComposerChip): ChatQuestionPart {
  switch (chip.type) {
    case 'kb':
      return { type: 'kbase', content: kbaseContent(chip), status: 0 };
    case 'skill':
      return { type: 'skill', content: skillContent(chip), status: 0 };
    default: {
      const unknown: never = chip.type;
      return unknown;
    }
  }
}

/**
 * 已上传完成的附件。准备中的文件还没有 fileKey，不进入本次请求。
 * @param file 输入框附件
 */
function fileContent(file: ComposerFile): string {
  return JSON.stringify({
    fileName: file.name,
    fileKey: file.fileKey ?? file.id,
    fileSize: file.size,
    systemDownloadUrl: file.systemDownloadUrl ?? '',
    previewUrl: file.previewUrl ?? ''
  });
}

/**
 * 按业务样例的顺序组 multiQuestion：知识库、正文、技能、文件。
 * 输入框是一整段正文，所以 text 只有一段，question 等于这段正文。
 * @param input 当前输入框状态
 */
export function buildChatRequest(input: ChatRequestInput): ChatRequest {
  const question = input.draft.trim();
  const readyFiles = input.files.filter((file) => !file.loading);
  const kbases = input.chips.filter((chip) => chip.type === 'kb').map(chipPart);
  const skills = input.chips.filter((chip) => chip.type === 'skill').map(chipPart);
  const texts = question ? [{ type: 'text', content: question, status: 0 as const }] : [];
  const files = readyFiles.map((file) => ({ type: 'File', content: fileContent(file), status: 0 as const }));
  const chatId = input.chatId;
  return {
    chatId,
    isFirstMessage: input.turns === 0 ? '1' : '0',
    question,
    topicId: chatId,
    questionType: 'manual',
    chatMode: 'default',
    multiQuestion: [...kbases, ...texts, ...skills, ...files],
    appId: input.appId ?? 8,
    isDeepThinking: input.askReason === '思考',
    isWebSearch: input.networkOn,
    modelName: input.modelName,
    additionalBody: {
      fileList: readyFiles.map((file) => ({
        fileType: 'file',
        fileId: file.fileKey ?? file.id,
        fileName: file.name
      })),
      mode: 'expert',
      terminal: 'web'
    },
    pluginExecutionType: 1,
    agentId: input.agentId || '0',
    additionalHeader: {
      platform: 'web',
      source: 'DWT',
      type: 'iframe',
      ...input.header
    },
    promptType: 'agent'
  };
}

/**
 * 用户气泡文案。有正文时用 question，否则用知识库、技能和文件名。
 * @param request 刚组好的请求
 */
export function requestBubbleText(request: ChatRequest): string {
  if (request.question) return request.question;
  return request.multiQuestion
    .map((part) => {
      if (part.type === 'text') return part.content;
      try {
        const data = JSON.parse(part.content) as { name?: string; skillName?: string; fileName?: string };
        return data.fileName || data.skillName || data.name || '';
      } catch {
        return '';
      }
    })
    .filter((text) => text.length > 0)
    .join('\n');
}
