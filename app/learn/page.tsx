import Link from 'next/link';
import { ArrowLeft, AlertTriangle, BookOpen, CheckCircle2, Clock3, ExternalLink, GraduationCap, Home, Layers3, ListChecks, Sparkles } from 'lucide-react';
import { FloatingAilinesChat } from '@/components/assistant/FloatingAilinesChat';
import { LastVisitedRecorder } from '@/components/course/LastVisitedRecorder';
import { LearnInteractiveLesson } from '@/components/LearnInteractiveLesson';
import { SiteHeader } from '@/components/site-header';
import { log } from '@/lib/log';
import { generateLearningAnswer } from '@/lib/ai/generateLearningAnswer';
import { buildUnavailableCourseContentNotice, validateUserVisibleCourseContent } from '@/lib/courseContentQuality';
import { getCurrentUser } from '@/lib/auth/currentUser';
import type { PlanMode } from '@/lib/ai/types';
import { getCourseOwnedByRequester } from '@/lib/course/courseRepository';
import { getLearningSession, upsertLearningSession } from '@/lib/course/learningSessionRepository';
import { type LearningAnswer } from '@/lib/learning/mockLearningAnswer';
import type { CourseStage, MockPlan } from '@/lib/mockPlan';
import { ResourceSearchError, searchResources } from '@/lib/search/searchResources';
import type { SearchResource } from '@/lib/search/resourceTypes';
import { checkUsageLimit, incrementUsage, type UsageScope } from '@/lib/membership/usage';
import { shouldChargeLearnGeneration, type LearningGenerationBillingOutcome } from '@/lib/membership/billing';

export const dynamic = 'force-dynamic';

const RESOURCE_SEARCH_TIMEOUT_MS = 15_000;

type LearnPageProps = {
  searchParams: Promise<{
    goal?: string;
    mode?: string;
    phaseName?: string;
    topic?: string;
    phaseIndex?: string;
    topicIndex?: string;
    courseId?: string;
    regenerate?: string;
    forceLearn?: string;
    retry?: string;
    anonymousId?: string;
  }>;
};

type LessonLocation = {
  phaseIndex: number;
  topicIndex: number;
  phaseName: string;
  topic: string;
};

function normalizeMode(value?: string): PlanMode {
  return value === 'lite' || value === 'deep' ? value : 'deep';
}

function decodeValue(value: string | undefined, fallback: string) {
  const trimmed = value?.trim();
  return trimmed || fallback;
}

function parsePositiveIndex(value: string | undefined, fallback: number) {
  const parsed = Number.parseInt(value || '', 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function safeArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function isStoredPlan(value: unknown): value is MockPlan {
  const plan = asRecord(value);
  return typeof plan.title === 'string' && Array.isArray(plan.courseStructure) && Array.isArray(plan.roadmap);
}

function normalizeCourseStructure(payload: unknown): CourseStage[] {
  const plan = asRecord(payload);
  const courseStructure = safeArray(plan.courseStructure)
    .map((stage) => {
      const record = asRecord(stage);
      const stageName = String(record.stage || record.name || record.title || '').trim();
      const topics = safeArray(record.topics || record.learningCards || record.cards || record.tasks)
        .map((topic) => typeof topic === 'string' ? topic : String(asRecord(topic).title || asRecord(topic).name || ''))
        .map((topic) => topic.trim())
        .filter(Boolean);
      return stageName && topics.length ? { stage: stageName, topics } : null;
    })
    .filter((stage): stage is CourseStage => Boolean(stage));

  if (courseStructure.length > 0) return courseStructure;

  return safeArray(plan.roadmap)
    .map((stage) => {
      const record = asRecord(stage);
      const stageName = String(record.name || record.stage || record.title || '').trim();
      const topics = safeArray(record.topics || record.learningCards || record.cards || record.tasks)
        .map((topic) => typeof topic === 'string' ? topic : String(asRecord(topic).title || asRecord(topic).name || ''))
        .map((topic) => topic.trim())
        .filter(Boolean);
      return stageName && topics.length ? { stage: stageName, topics } : null;
    })
    .filter((stage): stage is CourseStage => Boolean(stage));
}

function resolveLocation(input: {
  phaseIndex: number;
  topicIndex: number;
  phaseName?: string;
  topic?: string;
  courseStructure: CourseStage[];
  fallbackGoal: string;
}): LessonLocation {
  const phase = input.courseStructure[input.phaseIndex - 1];
  const topicFromStructure = phase?.topics[input.topicIndex - 1];
  return {
    phaseIndex: input.phaseIndex,
    topicIndex: input.topicIndex,
    phaseName: decodeValue(input.phaseName, phase?.stage || '当前阶段'),
    topic: decodeValue(input.topic, topicFromStructure || input.fallbackGoal),
  };
}

function createLearnHref(params: { courseId?: string; anonymousId?: string; goal: string; mode: PlanMode; phaseIndex: number; phaseName: string; topicIndex: number; topic: string }) {
  const searchParams = new URLSearchParams({
    goal: params.goal,
    mode: params.mode,
    phaseIndex: String(params.phaseIndex),
    phaseName: params.phaseName,
    topicIndex: String(params.topicIndex),
    topic: params.topic,
  });
  if (params.courseId) searchParams.set('courseId', params.courseId);
  if (params.anonymousId) searchParams.set('anonymousId', params.anonymousId);
  return `/learn?${searchParams.toString()}`;
}

function createProgressHref(goal: string, mode: PlanMode, courseId?: string, anonymousId?: string) {
  const params = new URLSearchParams({ goal, mode });
  if (courseId) params.set('courseId', courseId);
  if (anonymousId) params.set('anonymousId', anonymousId);
  return `/progress?${params.toString()}`;
}

function createPlanHref(goal: string, mode: PlanMode, courseId?: string, anonymousId?: string) {
  if (courseId) {
    const params = new URLSearchParams({ courseId });
    if (anonymousId) params.set('anonymousId', anonymousId);
    return `/plan?${params.toString()}`;
  }
  const params = new URLSearchParams({ goal, mode });
  if (anonymousId) params.set('anonymousId', anonymousId);
  return `/plan?${params.toString()}`;
}

function createPhaseHref(goal: string, mode: PlanMode, current: LessonLocation, courseId?: string, anonymousId?: string) {
  const params = new URLSearchParams({ goal, mode, phaseIndex: String(current.phaseIndex), phaseName: current.phaseName });
  if (courseId) params.set('courseId', courseId);
  if (anonymousId) params.set('anonymousId', anonymousId);
  return `/phase?${params.toString()}`;
}

function createNextHref(courseStructure: CourseStage[], current: LessonLocation, goal: string, mode: PlanMode, courseId?: string, anonymousId?: string) {
  const currentPhase = courseStructure[current.phaseIndex - 1];
  const nextTopic = currentPhase?.topics[current.topicIndex];
  if (nextTopic) {
    return createLearnHref({ courseId, anonymousId, goal, mode, phaseIndex: current.phaseIndex, phaseName: currentPhase.stage, topicIndex: current.topicIndex + 1, topic: nextTopic });
  }

  const nextPhase = courseStructure[current.phaseIndex];
  const firstTopic = nextPhase?.topics[0];
  if (nextPhase && firstTopic) {
    return createLearnHref({ courseId, anonymousId, goal, mode, phaseIndex: current.phaseIndex + 1, phaseName: nextPhase.stage, topicIndex: 1, topic: firstTopic });
  }

  return createPlanHref(goal, mode, courseId, anonymousId);
}

function createRegenerateHref(params: { goal: string; mode: PlanMode; courseId?: string; anonymousId?: string; phaseName: string; topic: string; phaseIndex: number; topicIndex: number }) {
  const href = createLearnHref(params);
  return `${href}&regenerate=1&forceLearn=1&retry=${Date.now()}`;
}

function getModeText(mode: PlanMode) {
  return mode === 'lite'
    ? { label: '快速学习', description: '精简讲解和练习，适合快速建立理解。' }
    : { label: '深度学习', description: '更完整的讲解、例题、练习、误区和检查点。' };
}

function getEstimatedMinutes(mode: PlanMode, answer: LearningAnswer) {
  const base = mode === 'lite' ? 16 : 28;
  return Math.max(base, answer.lessonSteps.length * 5 + answer.practice.length * 3);
}

function getDifficulty(mode: PlanMode) {
  return mode === 'lite' ? '入门' : '系统学习';
}

function findTaskId(_goal: string, _phaseName: string, _topic: string, _phaseIndex?: string, _topicIndex?: string) {
  return undefined;
}

async function searchLearningResources(query: string) {
  try {
    const result = await Promise.race([
      searchResources(query),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new ResourceSearchError('资料搜索未完成，请稍后重试。', 502)), RESOURCE_SEARCH_TIMEOUT_MS);
      }),
    ]);

    return { resources: [...result.resources].sort((a, b) => b.score - a.score).slice(0, 8), searchNotice: '' };
  } catch (error) {
    log.warn('Learning resource search fallback', error instanceof Error ? error.message : 'unknown error');
    return { resources: [] as SearchResource[], searchNotice: '已为你准备好本节课的学习内容。参考资料稍后可重新获取。' };
  }
}

function SectionTitle({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div>
      <p className="break-words text-sm font-semibold text-[var(--ailines-cyan)]">{eyebrow}</p>
      <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--ailines-text)]">{title}</h2>
    </div>
  );
}


function LearningGenerationPendingState({ regenerateHref, planHref, phaseHref, hasCourseId, message }: { regenerateHref: string; planHref: string; phaseHref?: string; hasCourseId?: boolean; message?: string }) {
  return (
    <main className="liquid-page mobile-app-page">
      <SiteHeader />
      <div className="mx-auto flex min-h-[70vh] w-full max-w-3xl items-center justify-center px-4 py-12 md:px-6">
        <section className="liquid-surface-strong liquid-edge-highlight w-full p-6 text-center sm:p-8">
          <AlertTriangle className="mx-auto h-10 w-10 text-amber-200" />
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-[var(--ailines-text)]">这节课暂未生成完成</h1>
          <p className="mt-3 text-base leading-7 text-[var(--ailines-muted)]">{message || '这节课暂未生成完成。你可以重新生成，或返回课程大纲选择其他学习点。'}</p>
          <p className="mt-2 text-sm leading-6 text-[var(--ailines-muted)]">{hasCourseId ? '如果重新生成仍失败，建议先返回阶段页或课程大纲，换一个学习点继续。' : '当前链接缺少 courseId，建议从课程大纲进入本节课，以便 AILINES AI 读取完整课程骨架。'}</p>
          <div className="mobile-button-stack mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Link href={regenerateHref} className="liquid-button inline-flex min-h-11 items-center justify-center px-5 text-sm">重新生成本课</Link>
            <Link href={planHref} className="liquid-button-secondary inline-flex min-h-11 items-center justify-center px-5 text-sm">返回课程大纲</Link>
            {phaseHref ? <Link href={phaseHref} className="liquid-button-ghost inline-flex min-h-11 items-center justify-center px-5 text-sm">返回阶段页</Link> : null}
            {!hasCourseId ? <Link href="/" className="liquid-button-ghost inline-flex min-h-11 items-center justify-center px-5 text-sm">返回首页</Link> : null}
          </div>
        </section>
      </div>
    </main>
  );
}

function FriendlyMissingState({ courseId }: { courseId?: string }) {
  return (
    <main className="liquid-page mobile-app-page">
      <SiteHeader />
      <div className="mx-auto flex min-h-[70vh] w-full max-w-3xl items-center justify-center px-4 py-12 md:px-6">
        <section className="liquid-surface-strong liquid-edge-highlight w-full p-6 text-center sm:p-8">
          <AlertTriangle className="mx-auto h-10 w-10 text-amber-200" />
          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-[var(--ailines-text)]">暂时无法加载这节课</h1>
          <p className="mt-3 text-base leading-7 text-[var(--ailines-muted)]">
            {courseId ? '这个课程不存在、已失效，或当前账号没有访问权限。请从“我的课堂”或课程大纲重新进入。' : '缺少课程目标或学习点信息。请先生成课程大纲，再进入具体学习点。'}
          </p>
          <div className="mobile-button-stack mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Link href="/" className="liquid-button-secondary inline-flex min-h-11 items-center justify-center gap-2 px-5 text-sm"><Home className="h-4 w-4" />返回首页</Link>
            <Link href={courseId ? `/plan?courseId=${encodeURIComponent(courseId)}` : '/'} className="liquid-button inline-flex min-h-11 items-center justify-center gap-2 px-5 text-sm"><ListChecks className="h-4 w-4" />返回课程大纲</Link>
          </div>
        </section>
      </div>
    </main>
  );
}

export default async function LearnPage({ searchParams }: LearnPageProps) {
  const params = await searchParams;
  const courseId = params.courseId?.trim() || '';
  const anonymousId = params.anonymousId?.trim() || undefined;
  const user = await getCurrentUser();
  const shouldRegenerate = params.regenerate === '1' || params.forceLearn === '1' || Boolean(params.retry);

  let courseStructure: CourseStage[] = [];
  let courseGoal = decodeValue(params.goal, '学习');
  let mode = normalizeMode(params.mode);
  let courseTitle = courseGoal;
  let ownedCourse: Awaited<ReturnType<typeof getCourseOwnedByRequester>> = null;

  if (courseId) {
    ownedCourse = await getCourseOwnedByRequester({ courseId, userId: user?.id, anonymousId }).catch((error) => {
      log.warn('Learn course ownership check failed', error instanceof Error ? error.message : 'unknown');
      return null;
    });
    if (!ownedCourse || !ownedCourse.snapshots[0]) return <FriendlyMissingState courseId={courseId} />;
    courseGoal = ownedCourse.goal;
    mode = normalizeMode(ownedCourse.mode);
    courseTitle = ownedCourse.title || courseGoal;
    const payload = ownedCourse.snapshots[0].payload;
    if (isStoredPlan(payload)) courseTitle = payload.title || courseTitle;
    courseStructure = normalizeCourseStructure(payload);
  }

  const location = resolveLocation({
    phaseIndex: parsePositiveIndex(params.phaseIndex, 1),
    topicIndex: parsePositiveIndex(params.topicIndex, 1),
    phaseName: params.phaseName,
    topic: params.topic,
    courseStructure,
    fallbackGoal: courseGoal,
  });

  if (!courseId && !params.goal?.trim() && !params.topic?.trim()) return <FriendlyMissingState />;

  const sessionAnonymousId = ownedCourse?.anonymousId || anonymousId;
  const progressHref = createProgressHref(courseGoal, mode, courseId, sessionAnonymousId);
  const planHref = createPlanHref(courseGoal, mode, courseId, sessionAnonymousId);
  const phaseHref = createPhaseHref(courseGoal, mode, location, courseId, sessionAnonymousId);
  const regenerateHref = createRegenerateHref({ goal: courseGoal, mode, courseId, anonymousId: sessionAnonymousId, ...location });
  const nextHref = createNextHref(courseStructure, location, courseGoal, mode, courseId, sessionAnonymousId);
  const modeText = getModeText(mode);
  const searchQuery = `${courseGoal} ${location.phaseName} ${location.topic} 学习资料 教程 例题 练习`;
  let restoredFromSession = false;
  let answer: LearningAnswer;
  let notice = '';
  // 只有全新生成且通过全部门禁、会话保存成功时才扣 learn_generate；
  // 记录生成结果，在最终质量门禁通过、即将成功返回前统一结算。
  let learnBilling: (LearningGenerationBillingOutcome & { scope: UsageScope | null }) | null = null;

  const canUseLearningSession = Boolean(courseId || sessionAnonymousId);
  const savedSession = canUseLearningSession && !shouldRegenerate
    ? await getLearningSession({ courseId, anonymousId: sessionAnonymousId, goal: courseGoal, mode, phaseIndex: location.phaseIndex, phaseName: location.phaseName, topicIndex: location.topicIndex, topicTitle: location.topic }).catch((error) => {
        log.warn('Learning session restore failed; generating fresh content.', error instanceof Error ? error.message : 'unknown');
        return null;
      })
    : null;

  if (savedSession?.content && typeof savedSession.content === 'object') {
    if (savedSession.fallbackUsed || savedSession.source === 'fallback') {
      log.warn('Learning session invalid cache blocked', { courseIdPresent: Boolean(courseId), phaseIndex: location.phaseIndex, topicIndex: location.topicIndex, source: savedSession.source, fallbackUsed: savedSession.fallbackUsed });
      return <LearningGenerationPendingState regenerateHref={regenerateHref} planHref={planHref} phaseHref={phaseHref} hasCourseId={Boolean(courseId)} message={buildUnavailableCourseContentNotice('这节微课程')} />;
    }
    answer = savedSession.content as unknown as LearningAnswer;
    if ((!answer.references || answer.references.length === 0) && Array.isArray(savedSession.references)) {
      answer = { ...answer, references: savedSession.references as LearningAnswer['references'] };
    }
    restoredFromSession = true;
    notice = '已恢复上次生成的学习内容';
  } else {
    const usage = await checkUsageLimit({ userId: user?.id, anonymousId: sessionAnonymousId, tier: user?.membershipTier, type: 'learn_generate' });
    let resources: SearchResource[] = [];
    let searchNotice = '';

    if (!usage.allowed) {
      log.warn('Learning generation blocked by usage limit', { courseIdPresent: Boolean(courseId), phaseIndex: location.phaseIndex, topicIndex: location.topicIndex });
      return <LearningGenerationPendingState regenerateHref={regenerateHref} planHref={planHref} phaseHref={phaseHref} hasCourseId={Boolean(courseId)} message="今日学习卡片生成次数已用完。这节课暂未生成完成，你可以升级会员或明天重新生成。" />;
    }

    const searchResult = await searchLearningResources(searchQuery);
    resources = searchResult.resources;
    searchNotice = searchResult.searchNotice;
    answer = await generateLearningAnswer({ goal: courseGoal, phaseName: location.phaseName, topic: location.topic, mode, resources });
    notice = searchNotice || answer.notice || (shouldRegenerate ? '已为你换一版讲解内容。' : '');

    const generatedValidation = validateUserVisibleCourseContent(answer, { goal: courseGoal, mode, phaseName: location.phaseName, topic: location.topic, availableTopics: Array.isArray(answer.keyConcepts) ? answer.keyConcepts : [], availableTasks: Array.isArray(answer.practice) ? answer.practice.map((item) => item.title) : [] });
    if (!generatedValidation.valid || !answer.lessonSteps.length || !answer.practice.length || !answer.checkpoint.length) {
      // 质量门禁未通过：不扣额度，直接返回待重试状态。
      log.warn('Learning generation quality rejected', { courseIdPresent: Boolean(courseId), providerCalled: true, learningSessionBypassed: shouldRegenerate, phaseIndex: location.phaseIndex, topicIndex: location.topicIndex, qualityValid: generatedValidation.valid, reasons: generatedValidation.reasons, fieldPaths: generatedValidation.fieldPaths, score: generatedValidation.score });
      return <LearningGenerationPendingState regenerateHref={regenerateHref} planHref={planHref} phaseHref={phaseHref} hasCourseId={Boolean(courseId)} message={answer.notice || buildUnavailableCourseContentNotice('这节微课程')} />;
    }

    const fallbackUsed = Boolean(answer.notice);

    // 保存失败不阻塞页面渲染，但按「保存失败不扣额度」契约跳过计费。
    let sessionSaved = true;
    if (canUseLearningSession) {
      try {
        await upsertLearningSession({
          courseId: courseId || undefined,
          anonymousId: sessionAnonymousId,
          goal: courseGoal,
          mode,
          phaseIndex: location.phaseIndex,
          phaseName: location.phaseName,
          topicIndex: location.topicIndex,
          topicTitle: location.topic,
          title: answer.title,
          summary: answer.summary,
          searchQuery,
          content: answer,
          references: answer.references,
          fallbackUsed,
          source: fallbackUsed ? 'fallback' : 'ai',
        });
      } catch (error) {
        sessionSaved = false;
        log.warn('Learning session save failed; page content still rendered.', error instanceof Error ? error.message : 'unknown');
      }
    }

    learnBilling = {
      usageAllowed: usage.allowed,
      generated: true,
      fallbackUsed,
      qualityValid: generatedValidation.valid,
      canPersistSession: canUseLearningSession,
      sessionSaved,
      scope: usage.scope,
    };
  }

  const answerValidation = validateUserVisibleCourseContent(answer, { goal: courseGoal, mode, phaseName: location.phaseName, topic: location.topic, availableTopics: Array.isArray(answer.keyConcepts) ? answer.keyConcepts : [], availableTasks: Array.isArray(answer.practice) ? answer.practice.map((item) => item.title) : [] });
  if (!answerValidation.valid || !Array.isArray(answer.lessonSteps) || !answer.lessonSteps.length || !Array.isArray(answer.practice) || !answer.practice.length || !Array.isArray(answer.checkpoint) || !answer.checkpoint.length) {
    log.warn('Learning answer final validation rejected', { courseIdPresent: Boolean(courseId), restoredFromSession, learningSessionBypassed: shouldRegenerate, phaseIndex: location.phaseIndex, topicIndex: location.topicIndex, qualityValid: answerValidation.valid, reasons: answerValidation.reasons, fieldPaths: answerValidation.fieldPaths, score: answerValidation.score });
    return <LearningGenerationPendingState regenerateHref={regenerateHref} planHref={planHref} phaseHref={phaseHref} hasCourseId={Boolean(courseId)} message={answer.notice || buildUnavailableCourseContentNotice('这节微课程')} />;
  }

  // 结算 learn_generate：只有全新生成 + 非兜底 + 质量通过 + 会话保存成功（或无会话需要保存），
  // 且在最终门禁通过、即将成功返回用户时才扣一次额度。
  if (learnBilling && shouldChargeLearnGeneration(learnBilling)) {
    await incrementUsage('learn_generate', learnBilling.scope);
  }

  const safeAnswer: LearningAnswer = {
    ...answer,
    keyConcepts: Array.isArray(answer.keyConcepts) ? answer.keyConcepts : [],
    lessonSteps: Array.isArray(answer.lessonSteps) ? answer.lessonSteps : [],
    examples: Array.isArray(answer.examples) ? answer.examples : [],
    practice: Array.isArray(answer.practice) ? answer.practice : [],
    commonMistakes: Array.isArray(answer.commonMistakes) ? answer.commonMistakes : [],
    checkpoint: Array.isArray(answer.checkpoint) ? answer.checkpoint : [],
    references: Array.isArray(answer.references) ? answer.references : [],
  };

  const taskId = findTaskId(courseGoal, location.phaseName, location.topic, String(location.phaseIndex), String(location.topicIndex));
  const estimatedMinutes = getEstimatedMinutes(mode, safeAnswer);
  const learningContextSummary = [
    `课程摘要：${safeAnswer.summary}`,
    `关键概念：${safeAnswer.keyConcepts.slice(0, 6).join('、')}`,
    ...safeAnswer.lessonSteps.slice(0, 3).map((step, index) => `步骤 ${index + 1}：${step.title}。${step.explanation}`),
  ].filter(Boolean).join('\n').slice(0, 1000);

  return (
    <main className="liquid-page mobile-app-page">
      {courseId ? <LastVisitedRecorder courseId={courseId} anonymousId={ownedCourse?.anonymousId || anonymousId} goal={courseGoal} mode={mode} lastPageType="learn" lastPhaseIndex={location.phaseIndex} lastPhaseName={location.phaseName} lastTopicIndex={location.topicIndex} lastTopicTitle={location.topic} /> : null}
      <SiteHeader />
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <section className="liquid-surface-strong liquid-edge-highlight animate-slide-up min-w-0 overflow-hidden p-4 sm:p-6">
          <div className="mobile-button-stack flex flex-wrap gap-2 md:gap-3">
            <Link href={progressHref} className="liquid-button-ghost inline-flex min-h-11 items-center gap-2 px-4 text-sm"><ArrowLeft className="h-4 w-4" />返回进度页</Link>
            <Link href={planHref} className="liquid-button-ghost inline-flex min-h-11 items-center gap-2 px-4 text-sm"><ListChecks className="h-4 w-4" />返回课程大纲</Link>
            <Link href="/" className="liquid-button-ghost inline-flex min-h-11 items-center gap-2 px-4 text-sm"><Home className="h-4 w-4" />返回首页</Link>
            <Link href={regenerateHref} className="liquid-button-secondary inline-flex min-h-11 items-center gap-2 px-4 text-sm"><Sparkles className="h-4 w-4" />换一版讲解</Link>
          </div>

          <div className="mt-8 grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-end">
            <div className="min-w-0">
              <div className="liquid-chip inline-flex items-center gap-2"><GraduationCap className="h-4 w-4" />AILINES AI 微课程</div>
              <p className="mt-4 break-words text-sm font-semibold text-[var(--ailines-cyan)]">{courseTitle} · {location.phaseName}</p>
              <h1 className="mt-2 break-words text-2xl font-semibold tracking-tight text-[var(--ailines-text)] sm:text-4xl lg:text-5xl">{safeAnswer.title}</h1>
              <p className="mt-4 max-w-3xl break-words text-base leading-8 text-[var(--ailines-text)] sm:text-lg">{safeAnswer.summary}</p>
              {notice ? <div className="liquid-alert-warn mt-4 break-words text-sm font-medium leading-6">{notice}</div> : null}
              {restoredFromSession ? <div className="liquid-alert-success mt-3 break-words text-sm font-semibold leading-6">已恢复上次通过质量门禁的学习内容。</div> : null}
            </div>
            <aside className="liquid-surface-soft min-w-0 p-4 sm:p-5">
              <p className="text-sm font-semibold text-[var(--ailines-cyan)]">当前完成状态</p>
              <div className="mt-4 grid gap-3 text-sm">
                <div className="flex min-w-0 items-center gap-2 break-words text-[var(--ailines-text)]"><BookOpen className="h-4 w-4 shrink-0 text-[var(--ailines-cyan)]" />主题：{location.topic}</div>
                <div className="flex min-w-0 items-center gap-2 break-words text-[var(--ailines-text)]"><Clock3 className="h-4 w-4 shrink-0 text-[var(--ailines-cyan)]" />预计 {estimatedMinutes} 分钟</div>
                <div className="flex min-w-0 items-center gap-2 break-words text-[var(--ailines-text)]"><Layers3 className="h-4 w-4 shrink-0 text-[var(--ailines-cyan)]" />难度：{getDifficulty(mode)}</div>
                <div className="liquid-surface-soft min-w-0 p-3 text-[var(--ailines-text)]"><span className="font-semibold">{modeText.label}</span><p className="mt-1 leading-6 text-[var(--ailines-muted)]">{modeText.description}</p></div>
              </div>
            </aside>
          </div>
        </section>

        <section id="objectives" className="liquid-surface min-w-0 p-4 sm:p-6">
          <SectionTitle eyebrow="你将学会" title="这节课的学习目标" />
          <div className="stagger-fade mt-5 grid gap-3 md:grid-cols-2">
            {safeAnswer.checkpoint.slice(0, 5).map((item) => <div key={item} className="liquid-surface-soft flex gap-3 p-4 text-sm leading-6 text-[var(--ailines-text)]"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-200" />{item}</div>)}
          </div>
        </section>

        <section id="concepts" className="liquid-surface min-w-0 p-4 sm:p-6">
          <SectionTitle eyebrow="核心概念" title={`围绕「${location.topic}」先理解这些关键点`} />
          <div className="stagger-fade mt-5 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {safeAnswer.keyConcepts.slice(0, 6).map((concept, index) => {
              const relatedStep = safeAnswer.lessonSteps[index % Math.max(1, safeAnswer.lessonSteps.length)];
              const relatedPractice = safeAnswer.practice[index % Math.max(1, safeAnswer.practice.length)];
              return (
                <article key={`${concept}-${index}`} className="liquid-panel interactive-card min-w-0 p-4">
                  <h3 className="break-words font-semibold text-[var(--ailines-text)]">{concept}</h3>
                  {relatedStep?.explanation ? <div className="liquid-prose mt-2"><p>{relatedStep.explanation}</p></div> : null}
                  {relatedPractice?.task ? <p className="liquid-alert-warn mt-3 break-words text-xs leading-5"><span className="font-semibold">本节练习：</span>{relatedPractice.task}</p> : null}
                </article>
              );
            })}
          </div>
        </section>

        <section id="lesson" className="liquid-surface min-w-0 p-4 sm:p-6">
          <SectionTitle eyebrow="课程讲解" title="按老师讲课的节奏理解它" />
          <div className="stagger-fade mt-6 space-y-4">
            {safeAnswer.lessonSteps.map((step, index) => (
              <article key={`${step.title}-${index}`} className="liquid-panel min-w-0 p-4 sm:p-5">
                <div className="flex min-w-0 flex-wrap items-center gap-3">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[rgba(34,211,238,0.4)] bg-[rgba(34,211,238,0.16)] text-sm font-bold text-[var(--ailines-cyan)]">{index + 1}</span>
                  <h3 className="min-w-0 break-words text-lg font-semibold text-[var(--ailines-text)]">Step {index + 1} · {step.title}</h3>
                  <span className="liquid-badge liquid-badge-neutral inline-flex">第 {index + 1} / {safeAnswer.lessonSteps.length} 步</span>
                </div>
                <div className="liquid-prose mt-4">
                  <p>{step.explanation}</p>
                </div>
                <div className="mt-4 grid gap-3 lg:grid-cols-3">
                  <div className="liquid-surface-soft min-w-0 break-words p-4 text-sm leading-6 text-[var(--ailines-text)]"><span className="break-words font-semibold text-white">例子：</span>{step.example}</div>
                  <div className="liquid-surface-soft min-w-0 break-words p-4 text-sm leading-6 text-[var(--ailines-text)]"><span className="break-words font-semibold text-white">行动：</span>{step.action}</div>
                  <div className="liquid-surface-soft min-w-0 break-words p-4 text-sm leading-6 text-[var(--ailines-text)]"><span className="break-words font-semibold text-white">检查：</span>{step.check}</div>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="examples" className="liquid-surface min-w-0 p-4 sm:p-6">
          <SectionTitle eyebrow="示例" title="看一遍完整案例或解法" />
          <div className="stagger-fade mt-5 grid gap-4 md:grid-cols-2">
            {safeAnswer.examples.map((example, index) => (
              <article key={`${example.title}-${index}`} className="liquid-panel interactive-card min-w-0 p-4 sm:p-5">
                <h3 className="break-words font-semibold text-[var(--ailines-text)]">{example.title}</h3>
                <div className="liquid-prose mt-2">
                  <p>{example.content}</p>
                  <ol>
                    {example.solution.map((item) => <li key={item}>{item}</li>)}
                  </ol>
                </div>
              </article>
            ))}
          </div>
        </section>

        <LearnInteractiveLesson answer={safeAnswer} completion={{ goal: courseGoal, mode, courseId, taskId, phaseIndex: location.phaseIndex, phaseName: location.phaseName, topicIndex: location.topicIndex, topic: location.topic, progressHref }} nextHref={nextHref} planHref={planHref} evidenceTracking={Boolean(user)} />

        <section id="summary" className="grid gap-6 lg:grid-cols-2">
          <div className="liquid-surface min-w-0 p-4 sm:p-6">
            <SectionTitle eyebrow="课堂总结" title="本节课重点回顾" />
            <ul className="mt-5 space-y-3">
              {safeAnswer.checkpoint.slice(0, 5).map((item) => <li key={item} className="liquid-surface-soft flex gap-3 p-4 text-sm leading-6 text-[var(--ailines-text)]"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-200" />{item}</li>)}
            </ul>
          </div>
          <div className="liquid-surface min-w-0 p-4 sm:p-6">
            <SectionTitle eyebrow="下一步推荐" title="学完后怎么继续" />
            <p className="mt-4 break-words text-sm leading-7 text-[var(--ailines-text)]">先确认你能完成本节练习和小测验。如果得分不稳定，建议回到“课程讲解”和“示例”重做一遍；如果已经掌握，就点击继续下一节。</p>
            {safeAnswer.commonMistakes.length ? <ul className="mt-4 space-y-2 text-sm leading-6">{safeAnswer.commonMistakes.slice(0, 4).map((mistake) => <li key={mistake} className="liquid-alert-warn break-words">常见误区：{mistake}</li>)}</ul> : null}
          </div>
        </section>

        {safeAnswer.references.length ? (
          <section id="references" className="liquid-surface min-w-0 p-4 sm:p-6">
            <SectionTitle eyebrow="参考资料" title="继续深入阅读" />
            <p className="mt-4 text-sm leading-6 text-[var(--ailines-text)]">以下资料已被 AILINES AI 用于整理本课内容，你可以继续深入阅读。</p>
            <p className="mt-2 break-words text-sm leading-6 text-[var(--ailines-text)]">{safeAnswer.resourceSummary}</p>
            <div className="mt-5 grid gap-3 md:grid-cols-2">
              {safeAnswer.references.map((resource) => (
                <a key={resource.url} href={resource.url} target="_blank" rel="noreferrer" className="liquid-surface-soft interactive-button block min-w-0 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0"><p className="break-words text-xs font-semibold text-[var(--ailines-cyan)]">{resource.source} · {resource.type}</p><h3 className="mt-2 break-words text-sm font-semibold leading-6 text-[var(--ailines-text)]">{resource.title}</h3></div>
                    <ExternalLink className="h-4 w-4 shrink-0 text-[var(--ailines-cyan)]" />
                  </div>
                </a>
              ))}
            </div>
          </section>
        ) : null}
      </div>
      <FloatingAilinesChat pageType="learn" goal={courseGoal} mode={mode} phaseName={location.phaseName} topic={location.topic} contextTitle={location.topic} contextSummary={learningContextSummary} />
    </main>
  );
}
