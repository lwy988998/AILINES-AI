import Link from 'next/link';
import { ArrowRight, BookOpen, Clock3, PlayCircle, Target } from 'lucide-react';
import { createLearnHref, createPhaseHref, createProgressLookup, getStageTopics } from '@/lib/course/courseLearningNavigation';
import type { LearningCardProgressItem } from '@/lib/course/learningCardProgressRepository';
import type { CourseStage, RoadmapStage } from '@/lib/mockPlan';

type RoadmapSectionProps = {
  goal: string;
  stages: RoadmapStage[];
  courseStructure?: CourseStage[];
  mode?: 'lite' | 'deep';
  courseId?: string;
  anonymousId?: string;
  cardProgressItems?: LearningCardProgressItem[];
};

export function RoadmapSection({ goal, stages, courseStructure = [], mode = 'deep', courseId, anonymousId, cardProgressItems = [] }: RoadmapSectionProps) {
  const getStatus = createProgressLookup(cardProgressItems);
  return (
    <section className="liquid-surface min-w-0 p-5 sm:p-8">
      <div className="mb-6">
        <p className="text-sm font-semibold text-[var(--ailines-cyan)]">学习路线 · Learning Roadmap</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--ailines-text)]">分阶段推进，每个阶段都有入口</h2>
      </div>
      <div className="stagger-fade grid gap-4 lg:grid-cols-2">
        {stages.map((stage, index) => {
          const phaseNo = index + 1;
          const phaseHref = createPhaseHref({ goal, mode, courseId, anonymousId, phaseIndex: phaseNo, phaseName: stage.name });
          const topics = getStageTopics(stage, courseStructure[index]);
          const firstTopic = topics[0];
          const firstLearnHref = firstTopic ? createLearnHref({ goal, mode, courseId, anonymousId, phaseIndex: phaseNo, phaseName: stage.name, topicIndex: 1, topic: firstTopic }) : phaseHref;
          const completedCount = topics.filter((_topic, topicIndex) => getStatus(phaseNo, topicIndex + 1) === 'completed').length;
          const inProgressCount = topics.filter((_topic, topicIndex) => getStatus(phaseNo, topicIndex + 1) === 'in_progress').length;
          const phaseCompleted = topics.length > 0 && completedCount >= topics.length;
          const phaseLearning = !phaseCompleted && (completedCount > 0 || inProgressCount > 0);

          return (
            <article key={stage.name} className="group interactive-card liquid-surface relative min-w-0 p-4 sm:p-5">
              <span aria-hidden className="pointer-events-none absolute bottom-0 left-[2.25rem] top-0 w-px bg-cyan-300/20 sm:left-[2.5rem]" />
              <span aria-hidden className="pointer-events-none absolute -bottom-4 left-[2.25rem] h-4 w-px bg-cyan-300/20 sm:left-[2.5rem]" />
              <div className="relative flex min-w-0 items-start gap-3 sm:gap-4">
                <div className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-cyan-300/40 bg-[#0a1226] text-sm font-semibold text-[var(--ailines-cyan)] shadow-[0_0_0_4px_rgba(34,211,238,0.10)] transition group-hover:border-cyan-300/70">
                  {phaseNo}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="break-words text-lg font-semibold text-[var(--ailines-text)] transition group-hover:text-[var(--ailines-cyan)]">{stage.name}</h3>
                  <div className="mt-3 flex min-w-0 flex-wrap gap-2 text-sm">
                    <span className="liquid-chip hidden items-center gap-1.5 sm:inline-flex">
                      <Clock3 className="h-3.5 w-3.5 text-[var(--ailines-cyan)]" />
                      {stage.duration}
                    </span>
                    <span className="liquid-chip inline-flex items-center gap-1.5">
                      <Target className="h-3.5 w-3.5 text-[var(--ailines-cyan)]" />
                      {topics.length} 个学习点
                    </span>
                    <span className={`liquid-badge inline-flex min-w-0 items-center gap-1.5 ${phaseCompleted ? 'liquid-badge-success' : phaseLearning ? 'liquid-badge-info' : 'liquid-badge-neutral'}`}>
                      {phaseCompleted ? '已完成' : phaseLearning ? `学习中 ${completedCount}/${topics.length}` : '未开始'}
                    </span>
                  </div>
                  <p className="mt-4 break-words font-medium leading-7 text-[var(--ailines-text)]">{stage.goal}</p>
                  <p className="mt-2 break-words text-sm leading-6 text-[var(--ailines-muted)]">{stage.description || '暂无说明'}</p>
                  {stage.output ? <p className="liquid-panel mt-3 break-words p-3 text-sm font-medium leading-6 text-[var(--ailines-text)]">阶段产出：{stage.output}</p> : null}
                  {stage.checkpoint ? <p className="mt-2 break-words text-sm leading-6 text-[var(--ailines-muted)]">检查点：{stage.checkpoint}</p> : null}
                  <div className="mobile-button-stack mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                    <Link href={phaseHref} className="liquid-button-secondary interactive-button hidden min-h-10 items-center justify-center gap-2 px-3 text-sm sm:inline-flex">
                      <BookOpen className="h-4 w-4" />查看阶段
                    </Link>
                    <Link href={firstLearnHref} className="liquid-button interactive-button inline-flex min-h-10 items-center justify-center gap-2 px-3 text-sm">
                      <PlayCircle className="h-4 w-4" />开始本阶段
                    </Link>
                    {firstTopic ? (
                      <Link href={firstLearnHref} className="liquid-button-ghost interactive-button hidden min-h-10 items-center justify-center gap-2 px-3 text-sm sm:inline-flex">
                        进入第一个知识点<ArrowRight className="h-4 w-4" />
                      </Link>
                    ) : null}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
