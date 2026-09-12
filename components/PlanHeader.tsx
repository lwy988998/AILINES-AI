import { Sparkles } from 'lucide-react';

type PlanHeaderProps = {
  goal: string;
  title: string;
  duration: string;
  summary: string;
  modeLabel: string;
  modeDescription: string;
};

export function PlanHeader({ goal, title, duration, summary, modeLabel, modeDescription }: PlanHeaderProps) {
  return (
    <section className="liquid-surface-strong liquid-edge-highlight overflow-hidden p-5 sm:p-8">
      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-end">
        <div className="min-w-0">
          <div className="liquid-chip liquid-chip-active mb-4 inline-flex items-center gap-2 text-sm font-medium">
            <Sparkles className="h-4 w-4" />
            静态学习方案
          </div>
          <h1 className="break-words text-2xl font-semibold tracking-tight text-[var(--ailines-text)] sm:text-4xl lg:text-5xl">
            {title}
          </h1>
          <p className="mt-4 max-w-3xl break-words text-base leading-8 text-[var(--ailines-muted)] sm:text-lg">
            {summary}
          </p>
        </div>
        <div className="liquid-surface-soft min-w-0 p-4 sm:p-5">
          <p className="text-sm font-medium text-[var(--ailines-cyan)]">当前学习目标</p>
          <p className="mt-2 break-words text-xl font-semibold text-[var(--ailines-text)] sm:text-2xl">{goal}</p>
          <p className="mt-3 break-words text-sm leading-6 text-[var(--ailines-muted)]">建议周期：{duration} · 适合从入门到完成作品集</p>
          <div className="liquid-panel mt-4 hidden px-3 py-2 md:block">
            <p className="text-xs font-semibold text-[var(--ailines-cyan)]">当前模式：{modeLabel}</p>
            <p className="mt-1 text-xs leading-5 text-[var(--ailines-muted)]">{modeDescription}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
