import { NextRequest, NextResponse } from 'next/server';
import { generateContextualLearningAnswer } from '@/lib/ai/generateContextualLearningAnswer';
import type { PlanMode } from '@/lib/ai/types';
import { searchResources } from '@/lib/search/searchResources';
import type { SearchResource } from '@/lib/search/resourceTypes';
import { getCurrentUserFromRequest } from '@/lib/auth/currentUser';
import { canUseFeature } from '@/lib/membership/permissions';
import { checkUsageLimit, incrementUsage } from '@/lib/membership/usage';
import { applyChargeToUsage, shouldChargeAssistantChat } from '@/lib/membership/billing';
import { getStudentBrainPromptContext } from '@/lib/student-brain';
import { createLogger, toLogError } from '@/lib/log';
import { withRequestLogging } from '@/lib/log-context';

const logger = createLogger('api');

export const dynamic = 'force-dynamic';

const RESOURCE_SEARCH_TIMEOUT_MS = 8_000;
const VALID_PAGE_TYPES = new Set(['plan', 'phase', 'progress', 'learn', 'home', 'unknown']);

type ChatBody = {
  question?: unknown;
  pageType?: unknown;
  goal?: unknown;
  mode?: unknown;
  phaseName?: unknown;
  topic?: unknown;
  contextTitle?: unknown;
  contextSummary?: unknown;
  messages?: unknown;
};

function sanitizeText(value: unknown, maxLength = 1000) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return trimmed.length > maxLength ? trimmed.slice(0, maxLength) : trimmed;
}

function normalizeMode(value: unknown): PlanMode {
  return value === 'lite' ? 'lite' : 'deep';
}

function normalizePageType(value: unknown) {
  const pageType = sanitizeText(value, 40);
  return VALID_PAGE_TYPES.has(pageType) ? pageType as 'plan' | 'phase' | 'progress' | 'learn' | 'home' | 'unknown' : 'unknown';
}

function normalizeMessages(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.slice(-8).map((item) => {
    const record = item && typeof item === 'object' ? item as Record<string, unknown> : {};
    const role = record.role === 'user' ? 'user' : record.role === 'assistant' ? 'assistant' : null;
    const content = sanitizeText(record.content, 1000);
    return role && content ? { role, content } : null;
  }).filter((item): item is { role: 'user' | 'assistant'; content: string } => Boolean(item));
}

function buildSearchQuery(body: {
  goal: string;
  phaseName: string;
  topic: string;
  question: string;
  contextTitle: string;
}) {
  return [body.goal, body.phaseName, body.topic, body.contextTitle, body.question, '学习资料 教程 例子 练习']
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .slice(0, 240);
}

async function searchResourcesSafely(query: string): Promise<SearchResource[]> {
  if (!query.trim()) return [];

  try {
    const result = await Promise.race([
      searchResources(query),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('resource search timeout')), RESOURCE_SEARCH_TIMEOUT_MS)),
    ]);

    return result.resources.slice(0, 5);
  } catch (error) {
    logger.warn('Learning chat resource search fallback', { error: toLogError(error) });
    return [];
  }
}

/**
 * 读取当前登录用户的 Student Brain 画像文本。
 *
 * - userId 只能来自服务端 session（route 里传 user?.id），客户端传入的 userId 一律忽略。
 * - 未登录（匿名）直接返回空字符串，不会去查任何正式用户的数据。
 * - 画像属于增强信息：查询失败只记一条不含私人内容的 warning，并退化为"没有画像"，
 *   绝不让 learning-chat 整体失败。
 */
async function loadStudentBrainContextSafely(userId?: string): Promise<string> {
  if (!userId) return '';

  try {
    return await getStudentBrainPromptContext(userId);
  } catch (error) {
    logger.warn('Learning chat student brain unavailable', { error: toLogError(error) });
    return '';
  }
}

export const POST = withRequestLogging(async (request: NextRequest) => {
  try {
    const rawBody = await request.json().catch(() => ({})) as ChatBody;
    const question = sanitizeText(rawBody.question, 1200);

    if (!question) {
      return NextResponse.json({ answer: '请先输入你想问的问题。', references: [] }, { status: 400 });
    }

    const user = await getCurrentUserFromRequest(request);
    const access = canUseFeature(user?.membershipTier, 'assistant_chat');
    if (!access.allowed) {
      return NextResponse.json({
        answer: access.reason || '浮动 AILINES AI 学习助手是 Pro 功能，升级后可在学习页面随时追问。',
        references: [],
        upgradeRequired: true,
        requiredTier: access.requiredTier || 'pro',
      }, { status: 200 });
    }

    const usage = await checkUsageLimit({ userId: user?.id, anonymousId: null, tier: user?.membershipTier, type: 'assistant_chat' });
    if (!usage.allowed) {
      return NextResponse.json({
        answer: '今日 AILINES AI 学习助手次数已用完，升级会员可获得更多额度。',
        references: [],
        usage,
      }, { status: 200 });
    }

    const context = {
      question,
      pageType: normalizePageType(rawBody.pageType),
      goal: sanitizeText(rawBody.goal, 300),
      mode: normalizeMode(rawBody.mode),
      phaseName: sanitizeText(rawBody.phaseName, 300),
      topic: sanitizeText(rawBody.topic, 300),
      contextTitle: sanitizeText(rawBody.contextTitle, 300),
      contextSummary: sanitizeText(rawBody.contextSummary, 1200),
      messages: normalizeMessages(rawBody.messages),
    };

    // Student Brain 与资源搜索并行：每次请求只读一次画像，且不额外增加响应延迟。
    // loadStudentBrainContextSafely 内部已做失败隔离，画像读不到时只是不注入。
    const [resources, studentBrainContext] = await Promise.all([
      searchResourcesSafely(buildSearchQuery(context)),
      loadStudentBrainContextSafely(user?.id),
    ]);

    const answer = await generateContextualLearningAnswer({ ...context, resources, studentBrainContext });
    // fallbackUsed 为 true 表示失败兜底/不可用回答：不扣 assistant_chat 额度。
    const charged = shouldChargeAssistantChat({ fallbackUsed: Boolean(answer.fallbackUsed) });
    if (charged) {
      await incrementUsage('assistant_chat', usage.scope);
    }
    const { fallbackUsed: _fallbackUsed, ...safeAnswer } = answer;

    return NextResponse.json({ ...safeAnswer, usage: { ...usage, ...applyChargeToUsage(usage, charged) } });
  } catch (error) {
    logger.warn('Learning chat fallback response', { error: toLogError(error) });
    return NextResponse.json({
      answer: '回答暂未生成完成。你可以稍后重试，或把问题补充得更具体后再次发送。',
      references: [],
    });
  }
});
