import { AIClientError, createChatCompletion, getAIRequestTimeoutMs, toSafeAIError } from '@/lib/ai/aiClient';
import { createGeneratePlanMessages, createJsonParseRetrySuffix } from '@/lib/ai/generatePlanPrompt';
import { parseAIJson } from '@/lib/ai/parseAIJson';
import { readCachedPlan, writeCachedPlan } from '@/lib/ai/planCache';
import { markCourseContentSource } from '@/lib/courseContentSource';
import type { GeneratedPlan, PlanMode } from '@/lib/ai/types';
import { createLogger, toLogError } from '@/lib/log';

const PLAN_ATTEMPT_TIMEOUT_MS: Record<PlanMode, number> = { lite: 75_000, deep: 80_000 };
const PLAN_TOTAL_TIMEOUT_MS: Record<PlanMode, number> = { lite: 200_000, deep: 220_000 };
const PLAN_MAX_TOKENS: Record<PlanMode, number> = { lite: 4800, deep: 7600 };
const logger = createLogger('plan');


export class GeneratePlanError extends Error {
  status: number;
  type: string;

  constructor(message: string, status = 502, type = 'unknown') {
    super(message);
    this.name = 'GeneratePlanError';
    this.status = status;
    this.type = type;
  }
}

function safeGoalHash(goal: string) {
  let hash = 0;
  for (let index = 0; index < goal.length; index += 1) hash = ((hash << 5) - hash + goal.charCodeAt(index)) | 0;
  return Math.abs(hash).toString(16);
}

function toGeneratePlanError(error: unknown) {
  const safeError = toSafeAIError(error);
  const status = safeError.type === 'missing_config' ? 503 : safeError.type === 'auth_error' ? 503 : safeError.type === 'timeout' ? 504 : 502;
  return new GeneratePlanError('课程内容暂未生成完成，请稍后重试。', status, safeError.type);
}

function createTimeoutError() {
  return new AIClientError('timeout', 'Course generation timed out');
}

async function withHardTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(createTimeoutError()), timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

function getPlanAttemptTimeoutMs(mode: PlanMode) {
  return Math.min(getAIRequestTimeoutMs(PLAN_ATTEMPT_TIMEOUT_MS[mode]), PLAN_ATTEMPT_TIMEOUT_MS[mode]);
}

export async function generatePlanWithAI(goal: string, mode: PlanMode = 'deep', options: { bypassCache?: boolean } = {}): Promise<GeneratedPlan> {
  const safeGoal = goal.trim();
  const safeMode: PlanMode = mode === 'lite' ? 'lite' : 'deep';

  if (!safeGoal) {
    throw new GeneratePlanError('请提供学习目标', 400, 'invalid_request');
  }

  const cachedPlan = options.bypassCache ? null : await readCachedPlan(safeGoal, safeMode);

  if (cachedPlan) {
    const taggedCachedPlan = markCourseContentSource(cachedPlan, 'legacy-ai');
    logger.info('AI plan cache hit', { mode: safeMode, goalHash: safeGoalHash(safeGoal) });
    return taggedCachedPlan;
  }

  logger.debug(options.bypassCache ? 'AI plan cache bypass' : 'AI plan cache miss', { mode: safeMode, bypassCache: Boolean(options.bypassCache) });

  try {
    return await withHardTimeout((async () => {
      const messages = createGeneratePlanMessages(safeGoal, safeMode);
      const content = await createChatCompletion({
        purpose: 'plan',
        messages,
        temperature: safeMode === 'lite' ? 0.25 : 0.3,
        maxTokens: PLAN_MAX_TOKENS[safeMode],
        responseFormat: 'json_object',
        timeoutMs: getPlanAttemptTimeoutMs(safeMode),
        maxAttempts: 1,
      });

      let plan: GeneratedPlan;

      try {
        plan = markCourseContentSource(parseAIJson<GeneratedPlan>(content), 'ai');
      } catch (error) {
        const safeError = toSafeAIError(error);
        if (safeError.type !== 'json_parse_error') throw error;

        // 仅 JSON 解析失败时兜底重试一次（不跑质量审核）。
        logger.warn('AI plan JSON parse failed, retrying once', {
          mode: safeMode,
          goalHash: safeGoalHash(safeGoal),
          rawLength: content.length,
        });
        const retryContent = await createChatCompletion({
          purpose: 'plan',
          messages: createGeneratePlanMessages(`\n${safeGoal}${createJsonParseRetrySuffix()}`, safeMode),
          temperature: 0.25,
          maxTokens: PLAN_MAX_TOKENS[safeMode],
          responseFormat: 'json_object',
          timeoutMs: getPlanAttemptTimeoutMs(safeMode),
          maxAttempts: 1,
        });
        plan = markCourseContentSource(parseAIJson<GeneratedPlan>(retryContent), 'ai');
      }

      await writeCachedPlan(safeGoal, safeMode, plan);
      logger.info('AI plan generated', { mode: safeMode, goalHash: safeGoalHash(safeGoal), rawLength: content.length });
      return plan;
    })(), PLAN_TOTAL_TIMEOUT_MS[safeMode]);
  } catch (error) {
    const safeError = error instanceof AIClientError ? error : toSafeAIError(error, 'unknown');
    logger.error('AI plan generation failed', {
      name: safeError.name,
      message: safeError.message,
      code: safeError.type,
      status: safeError.status,
      provider: safeError.provider,
      baseUrl: safeError.baseUrl,
      model: safeError.model,
      route: 'generatePlanWithAI',
      mode: safeMode,
      goalHash: safeGoalHash(safeGoal),
      providerCalled: safeError.type !== 'missing_config',
      error: toLogError(safeError),
    });
    throw toGeneratePlanError(safeError);
  }
}
