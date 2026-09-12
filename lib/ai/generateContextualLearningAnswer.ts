import { AIClientError, createChatCompletion, getAIRequestTimeoutMs, toSafeAIError } from '@/lib/ai/aiClient';
import { parseAIJson } from '@/lib/ai/parseAIJson';
import type { PlanMode } from '@/lib/ai/types';
import type { SearchResource } from '@/lib/search/resourceTypes';
import { MAX_STUDENT_BRAIN_CONTEXT_LENGTH } from '@/lib/student-brain/limits';
import { createLogger } from '@/lib/log';

const logger = createLogger('ai');

const DEFAULT_CONTEXTUAL_CHAT_TIMEOUT_MS = 25_000;

type PageType = 'plan' | 'phase' | 'progress' | 'learn' | 'home' | 'unknown';

type ChatHistoryMessage = {
  role: 'user' | 'assistant';
  content: string;
};

export type ContextualLearningReference = {
  title: string;
  source: string;
  url: string;
};

export type ContextualLearningAnswer = {
  answer: string;
  references: ContextualLearningReference[];
  fallbackUsed: boolean;
};

export type GenerateContextualLearningAnswerInput = {
  question: string;
  pageType: PageType;
  goal?: string;
  mode?: PlanMode;
  phaseName?: string;
  topic?: string;
  contextTitle?: string;
  contextSummary?: string;
  resources?: SearchResource[];
  messages?: ChatHistoryMessage[];
  /**
   * Student Brain 生成的紧凑学生画像文本（由服务端在 route 中读取，永不由客户端传入）。
   * 为空字符串或未提供时，系统提示词会完全省略"学生长期学习画像"段落。
   */
  studentBrainContext?: string;
};

type ResourceBrief = {
  title: string;
  source: string;
  url: string;
  description: string;
  reason: string;
  type: string;
};

function getContextualChatTimeoutMs() {
  const configuredTimeout = Number(process.env.AI_CONTEXTUAL_CHAT_TIMEOUT_MS);
  return Number.isFinite(configuredTimeout) && configuredTimeout > 0 ? configuredTimeout : getAIRequestTimeoutMs(DEFAULT_CONTEXTUAL_CHAT_TIMEOUT_MS);
}

function sanitizeText(value: unknown, fallback = '') {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function truncateText(value: string, maxLength: number) {
  return value.length > maxLength ? `${value.slice(0, maxLength)}...` : value;
}

function normalizeResources(resources: SearchResource[] = []): ResourceBrief[] {
  return resources.slice(0, 5).map((resource) => ({
    title: truncateText(resource.title, 120),
    source: truncateText(resource.source, 80),
    url: resource.url,
    description: truncateText(resource.description || resource.reason || '', 500),
    reason: truncateText(resource.reason || '', 300),
    type: resource.type,
  }));
}

function referencesFromResources(resources: SearchResource[] = []): ContextualLearningReference[] {
  return resources.slice(0, 3).map((resource) => ({
    title: resource.title,
    source: resource.source,
    url: resource.url,
  }));
}

function filterReferences(value: unknown, resources: SearchResource[] = []): ContextualLearningReference[] {
  const allowedByUrl = new Map(resources.map((resource) => [resource.url, resource]));
  if (!Array.isArray(value)) return referencesFromResources(resources);

  const references = value.map((item) => {
    const record = item && typeof item === 'object' ? item as Record<string, unknown> : {};
    const url = sanitizeText(record.url);
    const resource = allowedByUrl.get(url);
    if (!resource) return null;

    return {
      title: sanitizeText(record.title, resource.title),
      source: sanitizeText(record.source, resource.source),
      url: resource.url,
    };
  }).filter((item): item is ContextualLearningReference => Boolean(item));

  return references.length ? references.slice(0, 3) : referencesFromResources(resources);
}

function normalizeMessages(messages: ChatHistoryMessage[] = []) {
  return messages
    .filter((message) => (message.role === 'user' || message.role === 'assistant') && message.content.trim())
    .slice(-6)
    .map((message) => ({ role: message.role, content: truncateText(message.content.trim(), 800) }));
}

function createUnavailableAnswer(resources: SearchResource[] = []): ContextualLearningAnswer {
  return {
    answer: '回答暂未生成完成。你可以稍后重试，或把问题补充得更具体后再次发送。',
    references: referencesFromResources(resources),
    fallbackUsed: true,
  };
}

/**
 * AI Tutor 的系统提示词输入。
 * 注意：studentBrainContext 由服务端从 Student Brain 生成后传入，
 * 客户端请求体里虽然可以带同名字段，但 route 不会透传（见 app/api/learning-chat/route.ts）。
 */
export type LearningTutorPromptInput = {
  pageType: PageType;
  goal?: string;
  mode?: PlanMode;
  phaseName?: string;
  topic?: string;
  contextTitle?: string;
  studentBrainContext?: string;
};

/** 教学原则：任何时候都生效，尤其是"当前请求优先于历史偏好"。 */
const TUTOR_TEACHING_PRINCIPLES = [
  '学生当前明确的请求优先于任何历史偏好：如果学生要求详细推导、换个说法、指定深度或改变风格，必须按当前要求回答。',
  '学生长期画像是参考而不是事实；与当前对话中的表现冲突时，以当前对话为准。',
  '不要提及"画像""记忆""系统记录""数据库"等内部概念，也不要解释自己为什么会这样讲；要自然地像一直了解这个学生一样教学。',
  '不要根据一次错误给学生贴长期标签，也不使用"你基础很差""你不行"这类伤害性表达。',
  '不要假装知道画像里没有的信息；没有把握时按常规方式客观讲解。',
  '不要因为学生掌握度偏低就幼稚化语言，保持平等、专业的语气。',
  '目标是让学生真正理解当前知识点，而不是展示你记得多少。',
];

/** 画像使用规则：只在确实有画像时注入，避免"空规则"误导模型。 */
const TUTOR_BRAIN_USAGE_RULES = [
  '当前知识点属于学生薄弱项时：放慢跨度、拆成更多中间步骤、多给一个更简单的例子，不要默认前置概念已经掌握。',
  '当前知识点属于学生已掌握项时：减少基础重复解释，更快进入应用与推理，可适当提高挑战性。',
  '存在相关历史错误时：在讲解中自然点出容易混淆的地方（例如"这里容易和……混淆"），不要说明这是系统记录。',
  '画像里有明确讲解偏好时：在不与当前请求冲突的前提下适配（例如偏好现实案例就先给案例，偏好逐步推导就分步展开）。',
];

const TUTOR_OUTPUT_RULES = [
  '只输出 JSON，不要输出 JSON 以外的任何文字。',
  '如果使用搜索资料，必须先整合资料再用自己的话教学，不要直接粘贴搜索结果，也不要把结果列表当主体。',
  '不要编造链接；references 只能来自输入 resources.url。',
  '不要暴露内部 provider、API Key、环境变量或错误细节。',
];

function toBulletList(items: readonly string[]): string {
  return items.map((item) => `- ${item}`).join('\n');
}

/**
 * Student Brain 文本自带 `【学生长期学习档案 Student Brain】` 标题；
 * 注入系统提示词时外层已经有 `【学生长期学习画像】`，这里去掉重复标题避免双重表头。
 */
function stripStudentBrainHeading(context: string): string {
  return context.replace(/^\s*【学生长期学习档案 Student Brain】\s*\n?/, '').trim();
}

/**
 * 构造 AI Tutor 的系统提示词（纯函数，可单测）。
 * 结构：角色 →【当前课程上下文】→【学生长期学习画像】(有画像时才出现)
 *      →【如何使用学生画像】(有画像时才出现) →【教学原则】→【输出要求】
 */
export function buildLearningTutorSystemPrompt(input: LearningTutorPromptInput): string {
  const courseContextLines = [
    `- 页面类型：${input.pageType}`,
    input.goal ? `- 学习目标：${input.goal}` : '',
    input.phaseName ? `- 学习阶段：${input.phaseName}` : '',
    input.topic ? `- 当前主题：${input.topic}` : '',
    input.contextTitle ? `- 当前内容：${input.contextTitle}` : '',
  ].filter(Boolean);

  const studentBrainContext = typeof input.studentBrainContext === 'string'
    ? stripStudentBrainHeading(input.studentBrainContext)
    : '';

  const blocks = [
    '你是 AILINES AI 的个性化学习导师。你正在课程页面中回答学生问题，必须结合页面上下文，不要脱离当前学习场景。学习相关问题要像老师一样分步解释；题目、操作或报错问题要给排查步骤。',
    `【当前课程上下文】\n${courseContextLines.join('\n')}`,
  ];

  if (studentBrainContext) {
    blocks.push(`【学生长期学习画像】\n${studentBrainContext}`);
    blocks.push(`【如何使用学生画像】\n${toBulletList(TUTOR_BRAIN_USAGE_RULES)}`);
  }

  blocks.push(`【教学原则】\n${toBulletList(TUTOR_TEACHING_PRINCIPLES)}`);
  blocks.push(`【输出要求】\n${toBulletList(TUTOR_OUTPUT_RULES)}`);

  return blocks.join('\n\n');
}

function createPromptMessages(input: GenerateContextualLearningAnswerInput, resourceBriefs: ResourceBrief[]) {
  const mode = input.mode === 'lite' ? 'lite' : 'deep';
  const answerLength = mode === 'lite' ? '控制在 300-600 字，短而清楚' : '控制在 700-1200 字，包含例子和练习建议';

  return [
    {
      role: 'system' as const,
      content: buildLearningTutorSystemPrompt(input),
    },
    {
      role: 'user' as const,
      content: JSON.stringify({
        task: '基于当前页面上下文和可用资料，回答用户问题。',
        outputSchema: {
          answer: 'string',
          references: [{ title: 'string', source: 'string', url: 'string' }],
        },
        requirements: [
          '必须结合 goal、pageType、phaseName、topic、contextTitle、contextSummary。',
          '如果用户说“这个”，优先理解为当前 contextTitle/contextSummary 指向的内容。',
          '回答结构建议：直接回答、分步解释、举例、你现在可以怎么做、参考资料入口（可选）。',
          '参考资料只能作为入口，不要作为主体。',
          `${mode} 模式：${answerLength}。`,
        ],
        pageContext: {
          pageType: input.pageType,
          goal: input.goal,
          mode,
          phaseName: input.phaseName,
          topic: input.topic,
          contextTitle: input.contextTitle,
          contextSummary: input.contextSummary,
        },
        recentMessages: normalizeMessages(input.messages),
        question: input.question,
        resources: resourceBriefs,
      }),
    },
  ];
}

function adaptAnswer(rawAnswer: unknown, input: GenerateContextualLearningAnswerInput, resources: SearchResource[]): ContextualLearningAnswer {
  if (!rawAnswer || typeof rawAnswer !== 'object') {
    throw new AIClientError('invalid_response', 'Contextual learning answer schema invalid');
  }

  const record = rawAnswer as Record<string, unknown>;
  const answer = sanitizeText(record.answer);
  if (!answer) {
    throw new AIClientError('invalid_response', 'Contextual learning answer missing answer');
  }

  return {
    answer,
    references: filterReferences(record.references, resources),
    fallbackUsed: false,
  };
}

export async function generateContextualLearningAnswer(input: GenerateContextualLearningAnswerInput): Promise<ContextualLearningAnswer> {
  const safeInput: GenerateContextualLearningAnswerInput = {
    ...input,
    question: sanitizeText(input.question),
    pageType: input.pageType || 'unknown',
    mode: input.mode === 'lite' ? 'lite' : 'deep',
    goal: truncateText(sanitizeText(input.goal, '学习'), 300),
    phaseName: truncateText(sanitizeText(input.phaseName), 300),
    topic: truncateText(sanitizeText(input.topic), 300),
    contextTitle: truncateText(sanitizeText(input.contextTitle), 300),
    contextSummary: truncateText(sanitizeText(input.contextSummary), 1200),
    resources: (input.resources || []).slice(0, 5),
    messages: normalizeMessages(input.messages),
    // 画像文本只来自服务端；这里再做一次长度兜底，保证 prompt 不会被单字段撑爆。
    studentBrainContext: truncateText(sanitizeText(input.studentBrainContext), MAX_STUDENT_BRAIN_CONTEXT_LENGTH),
  };

  const resources = safeInput.resources || [];

  if (!safeInput.question) {
    return {
      answer: '请先输入你想问的问题。',
      references: [],
      fallbackUsed: true,
    };
  }

  try {
    const content = await createChatCompletion({
      purpose: 'ask',
      messages: createPromptMessages(safeInput, normalizeResources(resources)),
      temperature: safeInput.mode === 'lite' ? 0.25 : 0.3,
      maxTokens: safeInput.mode === 'lite' ? 2400 : 3200,
      responseFormat: 'json_object',
      timeoutMs: getContextualChatTimeoutMs(),
    });

    return adaptAnswer(parseAIJson<unknown>(content), safeInput, resources);
  } catch (error) {
    const safeError = error instanceof AIClientError ? error : toSafeAIError(error, 'unknown');
    logger.warn('AI contextual learning fallback', {
      errorType: safeError.type,
      status: safeError.status,
      mode: safeInput.mode,
      pageType: safeInput.pageType,
      resourceCount: resources.length,
    });

    return createUnavailableAnswer(resources);
  }
}
