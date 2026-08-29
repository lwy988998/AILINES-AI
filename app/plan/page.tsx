import Link from 'next/link';
import { Suspense } from 'react';
import { CourseHistoryRecorder } from '@/components/course/CourseHistoryRecorder';
import { CoursePlanView } from '@/components/course/CoursePlanView';
import { LitePlanView } from '@/components/course/LitePlanView';
import { StoredCoursePlan } from '@/components/course/StoredCoursePlan';
import { SiteHeader } from '@/components/site-header';
import { AilinesGeneratingState } from '@/components/ui/AilinesGeneratingState';
import { adaptGeneratedPlan, isRenderablePlan } from '@/lib/ai/adaptGeneratedPlan';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { GeneratePlanError, generatePlanWithAI } from '@/lib/ai/generatePlan';
import type { PlanMode } from '@/lib/ai/types';
import { type MockPlan } from '@/lib/mockPlan';
import { searchResources } from '@/lib/search/searchResources';
import { checkUsageLimit, incrementUsage } from '@/lib/membership/usage';
import { buildUnavailableCourseContentNotice, normalizeCoursePlanContent, validateUserVisibleCourseContent } from '@/lib/courseContentQuality';
import { canUseFeature } from '@/lib/membership/permissions';
import { UpgradeRequiredCard } from '@/components/membership/UpgradeRequiredCard';
import { log } from '@/lib/log';

export const dynamic = 'force-dynamic';

const RESOURCE_SEARCH_TIMEOUT_MS = 8_000;


function buildRetryHref(input: { goal: string; mode: PlanMode; anonymousId?: string }) {
  const params = new URLSearchParams({
    goal: input.goal,
    mode: input.mode,
    forcePlan: '1',
    bypassCache: 'true',
    retry: String(Date.now()),
  });
  if (input.anonymousId) params.set('anonymousId', input.anonymousId);
  return `/plan?${params.toString()}`;
}

function getGenerationFailureMessage(error: unknown) {
  const type = error instanceof GeneratePlanError ? error.type : 'unknown';
  if (type === 'timeout') return '\u751f\u6210\u8d85\u65f6\uff0c\u8bf7\u91cd\u8bd5\u3002';
  if (type === 'auth_error') return '\u5f53\u524d\u6a21\u578b\u63a5\u53e3\u8ba4\u8bc1\u5931\u8d25\uff0c\u8bf7\u68c0\u67e5\u670d\u52a1\u914d\u7f6e\u540e\u91cd\u8bd5\u3002';
  if (type === 'rate_limited') return 'AI \u670d\u52a1\u8bf7\u6c42\u8fc7\u4e8e\u9891\u7e41\uff0c\u8bf7\u7a0d\u540e\u91cd\u8bd5\u3002';
  if (type === 'invalid_response' || type === 'json_parse_error' || type === 'quality_rejected') return '\u751f\u6210\u5185\u5bb9\u672a\u901a\u8fc7\u8d28\u91cf\u68c0\u67e5\uff0c\u8bf7\u91cd\u65b0\u751f\u6210\u3002';
  if (type === 'missing_config') return '\u5f53\u524d\u6a21\u578b\u63a5\u53e3\u5c1a\u672a\u914d\u7f6e\uff0c\u8bf7\u68c0\u67e5\u670d\u52a1\u914d\u7f6e\u3002';
  return 'AI \u670d\u52a1\u6682\u65f6\u4e0d\u53ef\u7528\uff0c\u8bf7\u7a0d\u540e\u91cd\u8bd5\u3002';
}

function CourseGenerationPendingState({ goal, mode, anonymousId, message }: { goal: string; mode: PlanMode; anonymousId?: string; message?: string }) {
  const retryHref = buildRetryHref({ goal, mode, anonymousId });
  const liteRetryHref = '/plan?' + new URLSearchParams({ goal, mode: 'lite', forcePlan: '1', bypassCache: 'true', retry: String(Date.now()), ...(anonymousId ? { anonymousId } : {}) }).toString();
  const fallbackMessage = buildUnavailableCourseContentNotice('\u8fd9\u95e8\u8bfe\u7a0b');
  return (
    <div className="mx-auto flex min-h-[70vh] w-full max-w-3xl items-center justify-center px-4 py-12">
      <section className="rounded-3xl border border-amber-100 bg-white p-8 text-center shadow-sm shadow-sky-900/5">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-950">{'\u8bfe\u7a0b\u751f\u6210\u6682\u672a\u5b8c\u6210'}</h1>
        <p className="mt-3 text-base leading-7 text-slate-600">{message || fallbackMessage}</p>
        <p className="mt-2 text-sm leading-6 text-slate-500">{'\u4f60\u53ef\u4ee5\u70b9\u51fb\u91cd\u8bd5\uff0cAILINES AI \u4f1a\u91cd\u65b0\u6839\u636e'}{'"'}{goal}{'"'}{'\u751f\u6210\u5b66\u4e60\u8def\u7ebf\u3002\u684c\u9762\u5f00\u53d1\u73af\u5883\u8bf7\u786e\u8ba4\u672c\u5730\u670d\u52a1\u5df2\u542f\u52a8\uff0c\u6a21\u578b\u914d\u7f6e\u53ef\u7528\u3002'}</p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link href={retryHref} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-sky-700 px-5 text-sm font-semibold text-white transition hover:bg-sky-800 focus:outline-none focus:ring-4 focus:ring-sky-200">{'\u91cd\u8bd5\u751f\u6210'}</Link>
          {mode === 'deep' ? <Link href={liteRetryHref} className="inline-flex min-h-12 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 px-5 text-sm font-semibold text-sky-800 transition hover:bg-sky-100 focus:outline-none focus:ring-4 focus:ring-sky-100">{'\u5148\u751f\u6210\u5feb\u901f\u89c4\u5212'}</Link> : null}
          <Link href="/" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-slate-100">{'\u8fd4\u56de\u9996\u9875'}</Link>
        </div>
      </section>
    </div>
  );
}

type PlanPageProps = {
  searchParams: Promise<{
    goal?: string;
    mode?: string;
    forcePlan?: string;
    bypassCache?: string;
    retry?: string;
    courseId?: string;
    anonymousId?: string;
  }>;
};

export default async function PlanPage({ searchParams }: PlanPageProps) {
  const params = await searchParams;
  const courseId = params.courseId?.trim() || '';
  const rawGoal = params.goal?.trim() || '';
  const mode: PlanMode = params.mode === 'lite' || params.mode === 'deep' ? params.mode : 'deep';

  if (courseId) {
    return (
      <main className="learn-app-page min-h-screen bg-[#f5f9ff]">
        <SiteHeader />
        <Suspense
          fallback={
            <div className="mx-auto flex min-h-[calc(100dvh-5rem)] w-full max-w-6xl items-center justify-center px-4 py-6 sm:px-6 lg:px-8">
              <AilinesGeneratingState type="restore" estimatedSeconds={6} />
            </div>
          }
        >
          <StoredCoursePlan courseId={courseId} anonymousId={params.anonymousId?.trim() || undefined} />
        </Suspense>
      </main>
    );
  }

  return (
    <main className="learn-app-page min-h-screen bg-[#f5f9ff]">
      <SiteHeader />
      <Suspense
        fallback={
          <div className="mx-auto flex min-h-[calc(100dvh-5rem)] w-full max-w-6xl items-center justify-center px-4 py-6 sm:px-6 lg:px-8">
            <AilinesGeneratingState type={mode === 'lite' ? 'lite-plan' : rawGoal ? 'plan' : 'generic'} estimatedSeconds={mode === 'lite' ? 10 : 24} />
          </div>
        }
      >
        <GeneratedPlanContent params={{ ...params, goal: rawGoal, mode }} />
      </Suspense>
    </main>
  );
}

async function GeneratedPlanContent({ params }: { params: Awaited<PlanPageProps['searchParams']> & { goal: string; mode: PlanMode } }) {
  const rawGoal = params.goal;
  const mode = params.mode;
  const forcePlan = params.forcePlan === '1' || params.bypassCache === 'true' || Boolean(params.retry);
  const anonymousId = params.anonymousId?.trim() || undefined;
  const goal = rawGoal || '你的目标';
  const modeLabel = mode === 'lite' ? '快速规划' : '深度 AILINES AI 规划';
  const modeDescription = mode === 'lite' ? '轻量学习课程：保留讲解与练习，但阶段和资源更精简。' : '系统学习课程：更完整的阶段、分步讲解、课件、知识结构和练习。';

  let plan: MockPlan | null = null;
  let isAIPlan = false;
  let resourceSourceMessage = '以下为 AILINES AI 推荐资源';
  const retryHref = buildRetryHref({ goal, mode, anonymousId });

  const user = await getCurrentUser();
  const deepAccess = mode === 'deep' ? canUseFeature({ tier: user?.membershipTier, status: user?.membershipStatus, expiresAt: user?.membershipExpiresAt }, 'deep_plan') : { allowed: true };

  if (rawGoal && !deepAccess.allowed) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <UpgradeRequiredCard
          feature="deep_plan"
          title="需要升级会员"
          description={deepAccess.reason || '深度 AILINES AI 规划是 Pro 功能。你可以升级会员，或先使用快速规划。'}
          requiredTier={deepAccess.requiredTier || 'pro'}
          goal={goal}
          showLiteLink
        />
      </div>
    );
  }

  if (rawGoal) {
    const usage = await checkUsageLimit({ userId: user?.id, anonymousId, tier: user?.membershipTier, type: 'course_generate' });

    if (!usage.allowed) {
      return <CourseGenerationPendingState goal={goal} mode={mode} anonymousId={anonymousId} message="今日课程生成次数已用完。这门课程暂未生成完成，你可以升级会员或明天重新生成。" />;
    } else {
      try {
        const generatedPlan = await generatePlanWithAI(rawGoal, mode, { bypassCache: forcePlan });
        const adaptedPlan = adaptGeneratedPlan(generatedPlan, mode);

        if (!isRenderablePlan(adaptedPlan)) {
          throw new Error('内容暂未生成完成，请稍后重试。');
        }

        plan = normalizeCoursePlanContent(adaptedPlan, goal);
        const normalizedValidation = validateUserVisibleCourseContent(plan, { goal, mode, courseTitle: plan.title });
        if (!normalizedValidation.valid) {
          log.warn('AI plan normalized quality rejected', { mode, reasons: normalizedValidation.reasons, score: normalizedValidation.score });
          throw new Error('课程内容质量未通过');
        }
        isAIPlan = true;
        await incrementUsage('course_generate', usage.scope);
      } catch (error) {
        log.warn('Plan page generation failed', {
          name: error instanceof Error ? error.name : 'UnknownError',
          message: error instanceof Error ? error.message : 'unknown error',
          code: error instanceof GeneratePlanError ? error.type : 'unknown',
          status: error instanceof GeneratePlanError ? error.status : undefined,
          route: 'GET /plan',
          mode,
          goalLength: rawGoal.length,
        });
        return <CourseGenerationPendingState goal={goal} mode={mode} anonymousId={anonymousId} message={getGenerationFailureMessage(error)} />;
      }
    }

    try {
      const resourceSearch = await Promise.race([
        searchResources(rawGoal),
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error('resource search timeout')), RESOURCE_SEARCH_TIMEOUT_MS);
        }),
      ]);

      if (resourceSearch.resources.length > 0) {
        const searchedResources: MockPlan['resources'] = resourceSearch.resources.slice(0, 8).map((resource) => ({
          name: resource.title,
          type: resource.type,
          difficulty: resource.difficulty,
          free: resource.free,
          description: resource.description || resource.reason,
          href: resource.url,
        }));

        plan = normalizeCoursePlanContent({
          ...plan,
          resources: searchedResources,
        }, goal);
        resourceSourceMessage = '已为你补充全网真实学习资源';
      }
    } catch (error) {
      log.warn('Resource search fallback', error instanceof Error ? error.message : 'unknown error');
    }
  }

  if (!plan) {
    return <CourseGenerationPendingState goal={goal} mode={mode} anonymousId={anonymousId} />;
  }

  const notice = rawGoal ? (
    <section
      className={`flex flex-col gap-3 rounded-3xl border p-4 text-sm shadow-sm shadow-sky-900/5 sm:flex-row sm:items-center sm:justify-between ${
        isAIPlan ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-sky-100 bg-white text-slate-700'
      }`}
    >
      <div className="space-y-1">
        <p className="font-semibold text-slate-900">
          {isAIPlan ? (mode === 'lite' ? '已生成快速 AILINES AI 学习方案' : '已生成深度 AILINES AI 学习方案') : '已为你生成课程结构'}
        </p>
      </div>
      {!isAIPlan ? (
        <Link
          href={retryHref}
          className="inline-flex min-h-10 items-center justify-center rounded-xl bg-sky-600 px-4 text-sm font-semibold text-white transition hover:bg-sky-700 focus:outline-none focus:ring-4 focus:ring-sky-200"
        >
          重新生成
        </Link>
      ) : null}
    </section>
  ) : null;

  return (
    <>
      {rawGoal ? <CourseHistoryRecorder goal={rawGoal} mode={mode} title={plan.title || rawGoal} summary={plan.summary} source={isAIPlan ? 'ai' : 'ai-derived'} plan={plan} /> : null}
      {mode === 'lite' ? (
        <LitePlanView goal={goal} mode={mode} plan={plan} resourceSourceMessage={resourceSourceMessage} notice={notice} />
      ) : (
        <CoursePlanView
          goal={goal}
          mode={mode}
          plan={plan}
          modeLabel={modeLabel}
          modeDescription={modeDescription}
          resourceSourceMessage={resourceSourceMessage}
          notice={notice}
          membershipTier={user?.membershipTier || 'free'}
        />
      )}
    </>
  );
}
