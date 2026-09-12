'use client';

import Link from 'next/link';
import { BookOpen, CheckCircle2, ChevronLeft, ChevronRight, Eye, EyeOff, Layers3, Lightbulb, Presentation, RotateCcw, Sparkles, Target } from 'lucide-react';
import { useMemo, useState } from 'react';
import { LiquidEmptyState } from '@/components/ui/liquid-empty-state';
import type { PlanMode } from '@/lib/ai/types';
import { isGenericCourseText } from '@/lib/courseDomainQuality';
import { buildUnavailableCourseContentNotice } from '@/lib/courseContentQuality';
import type { CourseSlide, RoadmapStage } from '@/lib/mockPlan';

type CourseSlidesProps = {
  slides?: CourseSlide[];
  phases?: RoadmapStage[];
  title?: string;
  description?: string;
  goal?: string;
  mode?: PlanMode;
  courseId?: string;
  anonymousId?: string;
  phaseIndex?: number;
};

type InteractiveConcept = {
  title: string;
  detail: string;
};

function isNonEmptyText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function normalizeBullets(bullets?: string[]) {
  return Array.isArray(bullets) ? bullets.filter(isNonEmptyText) : [];
}

function stripPrefix(value: string) {
  return value.replace(/^(例子|现在你要做|完成检查|输出|目标|练习|检查点)[:：]\s*/i, '').trim();
}

function compactText(value: string, maxLength = 52) {
  const text = value.trim();
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength)}...`;
}

function hasSpecificSlideContent(slide: CourseSlide) {
  const visibleTexts = [slide.title, slide.subtitle || '', slide.content, slide.speakerNote || '', ...(slide.bullets || [])].filter(isNonEmptyText);
  return visibleTexts.length > 0 && visibleTexts.every((text) => !isGenericCourseText(text));
}

function slidesFromPhases(phases?: RoadmapStage[]): CourseSlide[] {
  const safePhases = Array.isArray(phases) ? phases : [];
  if (!safePhases.length) return [];

  return safePhases.flatMap((phase, index) => {
    const sourceSteps = Array.isArray(phase.steps) ? phase.steps : [];
    const sourceTasks = Array.isArray(phase.tasks) ? phase.tasks : [];
    const phaseName = phase.name || `阶段 ${index + 1}`;
    const baseSlide: CourseSlide | null = phase.description && !isGenericCourseText(phase.description)
      ? {
          title: phaseName,
          subtitle: phase.goal && !isGenericCourseText(phase.goal) ? phase.goal : phase.output || '',
          content: phase.description,
          bullets: [phase.output, phase.checkpoint, ...sourceTasks.slice(0, 3)].filter(isNonEmptyText).filter((item) => !isGenericCourseText(item)),
          speakerNote: phase.why && !isGenericCourseText(phase.why) ? phase.why : phase.description,
          relatedPhase: phase.name,
        }
      : null;

    const stepSlides = sourceSteps.slice(0, 3).map((step) => ({
      title: step.title,
      subtitle: phase.name,
      content: step.explanation,
      bullets: [step.example ? `例子：${step.example}` : '', step.action ? `行动：${step.action}` : '', step.check ? `检查：${step.check}` : ''].filter(isNonEmptyText).filter((item) => !isGenericCourseText(item)),
      speakerNote: step.check || step.action || step.explanation,
      relatedPhase: phase.name,
    })).filter(hasSpecificSlideContent);

    return [baseSlide, ...stepSlides].filter((slide): slide is CourseSlide => Boolean(slide && hasSpecificSlideContent(slide)));
  });
}

function getSlideConcepts(slide: CourseSlide | undefined, bullets: string[]): InteractiveConcept[] {
  const concepts = bullets.length > 0
    ? bullets.slice(0, 5).map((bullet, index) => ({
      title: compactText(stripPrefix(bullet), 34) || `知识点 ${index + 1}`,
      detail: stripPrefix(bullet),
    })).filter((concept) => concept.detail && !isGenericCourseText(concept.detail))
    : [];

  if (concepts.length > 0) return concepts;

  if (isNonEmptyText(slide?.content) && !isGenericCourseText(slide.content)) {
    return [{ title: compactText(slide.title || '本页知识点', 34), detail: slide.content }];
  }

  return [];
}

function getPhaseIndex(slide: CourseSlide | undefined, phases?: RoadmapStage[]) {
  if (!Array.isArray(phases) || phases.length === 0 || !isNonEmptyText(slide?.relatedPhase)) return 1;
  const index = phases.findIndex((phase) => phase.name === slide.relatedPhase);
  return index >= 0 ? index + 1 : 1;
}

function createLearnHref(input: { goal: string; mode: PlanMode; courseId?: string; anonymousId?: string; phaseIndex: number; phaseName: string; topicIndex: number; topic: string }) {
  const params = new URLSearchParams({
    goal: input.goal,
    mode: input.mode,
    phaseIndex: String(input.phaseIndex),
    phaseName: input.phaseName,
    topicIndex: String(input.topicIndex),
    topic: input.topic,
  });
  if (input.courseId) params.set('courseId', input.courseId);
  if (input.anonymousId) params.set('anonymousId', input.anonymousId);
  return `/learn?${params.toString()}`;
}

export function CourseSlides({ slides, phases, title = 'AILINES AI 互动课件', description = '用可点击、可练习的课件卡片快速理解本课程的学习路径和核心知识。', goal, mode = 'deep', courseId, anonymousId, phaseIndex: fixedPhaseIndex }: CourseSlidesProps) {
  const preparedSlides = useMemo(() => {
    const provided = Array.isArray(slides) ? slides.filter((slide) => (isNonEmptyText(slide.title) || isNonEmptyText(slide.content)) && hasSpecificSlideContent(slide)) : [];
    return provided.length > 0 ? provided : slidesFromPhases(phases);
  }, [slides, phases]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [expandedConceptIndex, setExpandedConceptIndex] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [completedSlides, setCompletedSlides] = useState<Set<number>>(new Set());
  const total = preparedSlides.length || 1;
  const safeCurrentIndex = Math.min(currentIndex, total - 1);
  const currentSlide = preparedSlides[safeCurrentIndex] || preparedSlides[0];
  const bullets = normalizeBullets(currentSlide?.bullets);
  const concepts = getSlideConcepts(currentSlide, bullets);
  const isFirst = safeCurrentIndex <= 0;
  const isLast = safeCurrentIndex >= total - 1;
  const progressPercent = Math.round(((safeCurrentIndex + 1) / total) * 100);
  const currentCompleted = completedSlides.has(safeCurrentIndex);
  const phaseIndex = fixedPhaseIndex || getPhaseIndex(currentSlide, phases);
  const phaseName = currentSlide?.relatedPhase || currentSlide?.subtitle || currentSlide?.title || '当前阶段';
  const topicIndex = safeCurrentIndex + 1;
  const topic = currentSlide?.title || phaseName;
  const canOpenLearn = Boolean(goal && topic);
  const learnHref = canOpenLearn ? createLearnHref({ goal: goal!, mode, courseId, anonymousId, phaseIndex, phaseName, topicIndex, topic }) : '';

  if (preparedSlides.length === 0) {
    const retryHref = goal ? `/plan?goal=${encodeURIComponent(goal)}&mode=${mode}&forcePlan=1&retry=${Date.now()}` : '/';
    return (
      <section className="liquid-surface min-w-0 p-6 sm:p-8">
        <p className="text-sm font-semibold text-[var(--ailines-cyan)]">互动课程课件</p>
        <div className="mt-3">
          <LiquidEmptyState
            icon={<Presentation className="h-5 w-5" />}
            title="课件内容暂未生成完成"
            description={buildUnavailableCourseContentNotice('这组课件')}
            action={
              <Link href={retryHref} className="liquid-button inline-flex min-h-11 px-5 text-sm">重新生成课程</Link>
            }
          />
        </div>
      </section>
    );
  }

  function setSlide(index: number) {
    setCurrentIndex(Math.max(0, Math.min(total - 1, index)));
    setExpandedConceptIndex(0);
    setShowHint(false);
  }

  function goPrevious() {
    setSlide(safeCurrentIndex - 1);
  }

  function goNext() {
    setSlide(safeCurrentIndex + 1);
  }

  function toggleCompleted() {
    setCompletedSlides((current) => {
      const next = new Set(current);
      if (next.has(safeCurrentIndex)) {
        next.delete(safeCurrentIndex);
      } else {
        next.add(safeCurrentIndex);
      }
      return next;
    });
  }

  return (
    <section className="liquid-surface liquid-edge-highlight min-w-0 overflow-hidden p-4 sm:p-6">
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-semibold text-[var(--ailines-cyan)]"><Presentation className="h-4 w-4" />互动课程课件</p>
          <h2 className="mt-2 break-words text-2xl font-semibold tracking-tight text-[var(--ailines-text)]">{title}</h2>
          <p className="mt-3 break-words text-sm leading-6 text-[var(--ailines-muted)]">{description}</p>
        </div>
        <div className="liquid-chip inline-flex w-fit items-center gap-2">
          <span className="text-sm font-semibold text-[var(--ailines-text)]">{safeCurrentIndex + 1}</span>
          <span className="text-[var(--ailines-muted)]">/</span>
          <span className="text-sm font-semibold text-[var(--ailines-text)]">{total}</span>
          <span className="text-[var(--ailines-muted)]">·</span>
          <span className="text-sm font-semibold text-[var(--ailines-cyan)]">{progressPercent}%</span>
        </div>
      </div>

      <div className="liquid-progress mb-5">
        <div className="liquid-progress-fill" style={{ width: `${progressPercent}%` }} />
      </div>

      <div className="mb-5 -mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
        {preparedSlides.map((slide, index) => {
          const selected = index === safeCurrentIndex;
          const done = completedSlides.has(index);
          return (
            <button
              key={`${slide.title}-${index}`}
              type="button"
              onClick={() => setSlide(index)}
              className={`interactive-button min-w-[180px] max-w-[240px] rounded-[var(--ailines-radius-md)] border px-4 py-3 text-left text-sm transition focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--ailines-focus)] ${selected ? 'border-[rgba(34,211,238,0.55)] bg-white/10 text-white' : 'border-white/12 bg-white/[0.04] text-[var(--ailines-muted)] hover:border-[rgba(34,211,238,0.4)] hover:bg-white/[0.08] hover:text-white'}`}
            >
              <span className="flex items-center gap-2 text-xs font-semibold">
                {done ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-200" /> : <Layers3 className="h-3.5 w-3.5 text-[var(--ailines-cyan)]" />}
                第 {index + 1} 页
              </span>
              <span className="mt-1 line-clamp-2 block font-semibold">{slide.title || '课程页'}</span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.35fr_0.65fr]">
        <article className="liquid-panel min-w-0 animate-fade-in p-4 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span className="liquid-badge liquid-badge-info inline-flex">第 {safeCurrentIndex + 1} 页</span>
              {isNonEmptyText(currentSlide?.relatedPhase) ? <span className="liquid-badge liquid-badge-neutral inline-flex">{currentSlide.relatedPhase}</span> : null}
              {currentCompleted ? <span className="liquid-badge liquid-badge-success inline-flex">已掌握</span> : null}
            </div>
          </div>

          <div className="mt-6 max-w-4xl min-w-0">
            <h3 className="break-words text-2xl font-semibold leading-tight tracking-tight text-[var(--ailines-text)] sm:text-4xl">{currentSlide?.title || '课程课件'}</h3>
            {isNonEmptyText(currentSlide?.subtitle) ? <p className="mt-3 break-words text-base font-semibold leading-7 text-[var(--ailines-cyan)] sm:text-lg">{currentSlide.subtitle}</p> : null}
            {isNonEmptyText(currentSlide?.content) ? (
              <div className="liquid-prose mt-5">
                <p>{currentSlide.content}</p>
              </div>
            ) : null}
          </div>

          <div className="stagger-fade mt-7 grid gap-3 md:grid-cols-2">
            {concepts.map((concept, index) => {
              const expanded = expandedConceptIndex === index;
              return (
                <button
                  key={`${concept.title}-${index}`}
                  type="button"
                  onClick={() => setExpandedConceptIndex(expanded ? -1 : index)}
                  className={`interactive-button min-w-0 rounded-[var(--ailines-radius-md)] border p-4 text-left transition focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--ailines-focus)] ${expanded ? 'border-[rgba(34,211,238,0.5)] bg-[rgba(34,211,238,0.1)]' : 'border-white/10 bg-white/[0.04] hover:border-[rgba(34,211,238,0.4)] hover:bg-white/[0.08]'}`}
                >
                  <span className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-sm font-semibold text-[var(--ailines-cyan)]">{index + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="break-words text-sm font-semibold text-[var(--ailines-text)]">{concept.title}</span>
                      {expanded ? <span className="mt-2 block break-words text-sm leading-6 text-[var(--ailines-text)]">{concept.detail}</span> : null}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </article>

        <aside className="space-y-4">
          <section className="liquid-surface min-w-0 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ailines-cyan)]">
              <Lightbulb className="h-4 w-4" />快速检查
            </div>
            <p className="mt-3 text-sm leading-6 text-[var(--ailines-muted)]">看完这一页后，先用一句话说出本页重点，再完成一个最小动作。</p>
            <button type="button" onClick={() => setShowHint((value) => !value)} className="liquid-button-secondary mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 text-sm">
              {showHint ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              {showHint ? '收起提示' : '查看提示'}
            </button>
            {showHint ? (
              <div className="liquid-panel liquid-prose mt-4 p-4">
                <p>{isNonEmptyText(currentSlide?.speakerNote) ? currentSlide.speakerNote : '把本页标题、关键概念和行动项串成一句话，再检查自己是否能独立复述。'}</p>
              </div>
            ) : null}
          </section>

          <section className="liquid-surface min-w-0 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-200">
              <Target className="h-4 w-4" />学习动作
            </div>
            <div className="mt-4 grid gap-2">
              <button type="button" onClick={toggleCompleted} className={`inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm font-semibold transition focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--ailines-focus)] ${currentCompleted ? 'rounded-[var(--ailines-radius-md)] border border-[rgba(52,211,153,0.4)] bg-[rgba(52,211,153,0.16)] text-emerald-100 hover:bg-[rgba(52,211,153,0.24)]' : 'liquid-button-secondary'}`}>
                <CheckCircle2 className="h-4 w-4" />{currentCompleted ? '已标记掌握' : '标记掌握'}
              </button>
              {canOpenLearn ? (
                <Link href={learnHref} className="liquid-button inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm">
                  <BookOpen className="h-4 w-4" />进入微课程
                </Link>
              ) : null}
            </div>
          </section>
        </aside>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <button type="button" onClick={goPrevious} disabled={isFirst} className="liquid-button-secondary inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm disabled:cursor-not-allowed disabled:opacity-50">
          <ChevronLeft className="h-4 w-4" />上一页
        </button>
        <button type="button" onClick={() => setSlide(0)} disabled={isFirst} className="liquid-button-ghost inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm disabled:cursor-not-allowed disabled:opacity-40">
          <RotateCcw className="h-4 w-4" />回到第一张
        </button>
        <button type="button" onClick={goNext} disabled={isLast} className="liquid-button inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm disabled:cursor-not-allowed disabled:opacity-50">
          下一页<ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-[var(--ailines-muted)]">
        <Sparkles className="h-3.5 w-3.5 text-[var(--ailines-cyan)]" />
        <span>本页掌握状态仅用于当前浏览，不会改变你的课程进度记录。</span>
      </div>
    </section>
  );
}
