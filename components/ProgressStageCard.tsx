'use client';

import Link from 'next/link';
import { ArrowRight, CheckCircle2, Circle, PlayCircle } from 'lucide-react';
import type { ProgressStage } from '@/lib/mockProgress';
import type { LearningCardStatus } from '@/lib/course/learningCardProgressRepository';

export const topicProgressPrefix = 'ailines-progress-topic:';

export type LearningCardStatusByKey = Record<string, LearningCardStatus>;

type ProgressStageCardProps = {
  stage: ProgressStage;
  goal: string;
  mode: 'lite' | 'deep';
  courseId?: string;
  anonymousId?: string;
  phaseIndex: number;
  statuses: LearningCardStatusByKey;
  onSetTopicStatus: (phaseIndex: number, topicIndex: number, status: LearningCardStatus) => void;
};

export function getLearningCardKey(phaseIndex: number, topicIndex: number) {
  return `${phaseIndex}:${topicIndex}`;
}

function createLearnHref(goal: string, mode: 'lite' | 'deep', courseId: string | undefined, anonymousId: string | undefined, stage: ProgressStage, phaseIndex: number, topic: string, topicIndex: number) {
  const params = new URLSearchParams({
    goal,
    mode,
    phaseName: stage.title,
    topic,
    phaseIndex: String(phaseIndex + 1),
    topicIndex: String(topicIndex + 1),
  });
  if (courseId) params.set('courseId', courseId);
  if (anonymousId) params.set('anonymousId', anonymousId);

  return `/learn?${params.toString()}`;
}

export function createTopicStorageKey(goal: string, phaseName: string, topic: string) {
  return `${topicProgressPrefix}${goal}:${phaseName}:${topic}`;
}

const statusLabel: Record<LearningCardStatus, string> = {
  not_started: '未学习',
  in_progress: '学习中',
  completed: '已完成',
};

function getActionLabel(status: LearningCardStatus) {
  if (status === 'completed') return '已学完';
  if (status === 'in_progress') return '继续学习';
  return '开始学习';
}

export function ProgressStageCard({ stage, goal, mode, courseId, anonymousId, phaseIndex, statuses, onSetTopicStatus }: ProgressStageCardProps) {
  const completedInStage = stage.tasks.filter((_task, topicIndex) => statuses[getLearningCardKey(phaseIndex, topicIndex)] === 'completed').length;

  return (
    <article className="liquid-surface liquid-edge-highlight min-w-0 p-4 sm:p-7">
      <div className="flex flex-col gap-2 border-b border-white/10 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--ailines-cyan)]">学习阶段</p>
          <h2 className="mt-1 break-words text-xl font-semibold tracking-tight text-[var(--ailines-text)]">{stage.title}</h2>
        </div>
        <span className="liquid-chip inline-flex w-fit">
          {completedInStage} / {stage.tasks.length}
        </span>
      </div>
      <ul className="mt-5 space-y-3">
        {stage.tasks.map((task, topicIndex) => {
          const status = statuses[getLearningCardKey(phaseIndex, topicIndex)] || 'not_started';
          const checked = status === 'completed';
          const isLearning = status === 'in_progress';
          const learnHref = createLearnHref(goal, mode, courseId, anonymousId, stage, phaseIndex, task.title, topicIndex);
          const topicStorageKey = createTopicStorageKey(goal, stage.title, task.title);
          const actionLabel = getActionLabel(status);
          const badgeClass = checked
            ? 'liquid-badge liquid-badge-success'
            : isLearning
              ? 'liquid-badge liquid-badge-info'
              : 'liquid-badge liquid-badge-neutral';
          const iconTileClass = checked
            ? 'border-emerald-400/30 bg-emerald-400/15 text-emerald-200'
            : isLearning
              ? 'border-sky-400/30 bg-sky-400/15 text-[var(--ailines-cyan)]'
              : 'border-white/15 bg-white/5 text-[var(--ailines-muted)]';

          return (
            <li key={task.id}>
              <div
                className="liquid-surface-soft interactive-card group min-w-0 p-4"
                data-topic-storage-key={topicStorageKey}
              >
                <Link
                  href={learnHref}
                  className="block rounded-[var(--ailines-radius-md)] focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--ailines-focus)]"
                  onClick={() => {
                    if (!checked) onSetTopicStatus(phaseIndex, topicIndex, 'in_progress');
                  }}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className={`mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--ailines-radius-md)] border ${iconTileClass}`}>
                      {checked ? <CheckCircle2 className="h-5 w-5" /> : <PlayCircle className="h-5 w-5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className={`min-w-0 break-words text-base font-semibold leading-6 ${checked ? 'text-[var(--ailines-muted)]' : 'text-[var(--ailines-text)]'}`}>{task.title}</h3>
                        <span className={`inline-flex ${badgeClass}`}>
                          {statusLabel[status]}
                        </span>
                      </div>
                      <p className="mt-2 break-words text-sm leading-6 text-[var(--ailines-muted)]">
                        AILINES AI 会先联网搜索资料，再整合成围绕这一学习点的课程、例题和练习。
                      </p>
                      <div className="group-hover:text-white mt-3 inline-flex items-center gap-2 text-sm font-semibold text-[var(--ailines-cyan)] transition">
                        {actionLabel}
                        <ArrowRight className="h-4 w-4" />
                      </div>
                    </div>
                  </div>
                </Link>
                <div className="mt-4 flex flex-col items-stretch gap-3 border-t border-white/10 pt-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="break-words text-xs font-medium text-[var(--ailines-muted)]">所属阶段：{stage.title}</p>
                  <button
                    type="button"
                    onClick={() => onSetTopicStatus(phaseIndex, topicIndex, checked ? 'not_started' : 'completed')}
                    className={`${checked ? 'liquid-button-ghost' : 'liquid-button-secondary'} inline-flex min-h-9 items-center gap-2 px-3 text-xs focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--ailines-focus)]`}
                  >
                    {checked ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
                    {checked ? '取消完成' : '标记完成'}
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </article>
  );
}
