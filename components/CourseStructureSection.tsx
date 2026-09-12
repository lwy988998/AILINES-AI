import Link from 'next/link';
import { ArrowRight, CheckCircle2, Circle, PlayCircle } from 'lucide-react';
import { createLearnHref, createProgressLookup } from '@/lib/course/courseLearningNavigation';
import type { LearningCardProgressItem } from '@/lib/course/learningCardProgressRepository';
import type { CourseStage } from '@/lib/mockPlan';

type CourseStructureSectionProps = {
  stages: CourseStage[];
  goal?: string;
  mode?: 'lite' | 'deep';
  courseId?: string;
  anonymousId?: string;
  cardProgressItems?: LearningCardProgressItem[];
};

export function CourseStructureSection({ stages, goal, mode = 'deep', courseId, anonymousId, cardProgressItems = [] }: CourseStructureSectionProps) {
  const canLinkToLearn = Boolean(goal);
  const getStatus = createProgressLookup(cardProgressItems);

  return (
    <section className="liquid-surface min-w-0 p-6 sm:p-8">
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[var(--ailines-cyan)]">课程结构</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--ailines-text)]">每个学习点都能直接进入微课程</h2>
        </div>
        <p className="text-sm text-[var(--ailines-muted)]">按顺序学，也可以直接选择卡住的知识点。</p>
      </div>
      <div className="stagger-fade grid gap-4 md:grid-cols-2">
        {stages.map((stage, phaseIndex) => (
          <article key={stage.stage} className="interactive-card liquid-surface-soft min-w-0 p-4 sm:p-5">
            <h3 className="break-words text-lg font-semibold text-[var(--ailines-text)]">{stage.stage}</h3>
            <ul className="mt-4 space-y-3">
              {stage.topics.map((topic, topicIndex) => {
                const phaseNo = phaseIndex + 1;
                const topicNo = topicIndex + 1;
                const status = getStatus(phaseNo, topicNo);
                const completed = status === 'completed';
                const inProgress = status === 'in_progress';
                const href = canLinkToLearn
                  ? createLearnHref({ goal: goal!, mode, courseId, anonymousId, phaseIndex: phaseNo, phaseName: stage.stage, topicIndex: topicNo, topic })
                  : '';

                return (
                  <li key={`${topic}-${topicIndex}`} className={`min-w-0 rounded-[var(--ailines-radius-md)] border p-3 text-sm leading-6 transition-all duration-200 hover:border-cyan-400/40 ${completed ? 'border-emerald-400/30 bg-emerald-400/10' : inProgress ? 'border-cyan-400/30 bg-cyan-400/10' : 'border-white/10 bg-white/5'}`}>
                    <div className="flex min-w-0 items-start gap-3">
                      {completed ? <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-emerald-200" /> : inProgress ? <PlayCircle className="mt-1 h-4 w-4 shrink-0 text-[var(--ailines-cyan)]" /> : <Circle className="mt-1 h-4 w-4 shrink-0 text-[var(--ailines-muted)]" />}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <span className="min-w-0 break-words font-medium text-[var(--ailines-text)]">{topic}</span>
                          <span className={`liquid-badge inline-flex w-fit shrink-0 items-center ${completed ? 'liquid-badge-success' : inProgress ? 'liquid-badge-info' : 'liquid-badge-neutral'}`}>
                            {completed ? '已完成' : inProgress ? '学习中' : '未开始'}
                          </span>
                        </div>
                        {canLinkToLearn ? (
                          <Link href={href} className="liquid-button-secondary interactive-button mt-3 inline-flex min-h-9 items-center justify-center gap-1.5 px-3 text-xs">
                            {completed ? '复习这一节' : inProgress ? '继续学习' : '开始学习'}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}
