import { BookOpen, Boxes, CheckCircle2, FolderGit2, HelpCircle, Route } from 'lucide-react';
import { capabilityItems } from '@/lib/examples';

const icons = [Route, BookOpen, FolderGit2, Boxes, HelpCircle, CheckCircle2];

export function CapabilityGrid() {
  return (
    <section className="mx-auto w-full max-w-6xl px-4 pb-16 pt-10 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--ailines-cyan)]">核心能力</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--ailines-text)]">从目标到行动计划</h2>
        </div>
        <p className="max-w-xl text-sm leading-6 text-[var(--ailines-muted)]">
          AILINES AI 会把学习目标拆成课程路线、阶段任务、学习资料和可记录的进度。
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {capabilityItems.map((item, index) => {
          const Icon = icons[index];
          return (
            <article
              key={item.title}
              className="liquid-surface interactive-card p-5"
            >
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/5 text-[var(--ailines-cyan)]">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="text-base font-semibold text-[var(--ailines-text)]">{item.title}</h3>
              <p className="mt-2 text-sm leading-6 text-[var(--ailines-muted)]">{item.description}</p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
