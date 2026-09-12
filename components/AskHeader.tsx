import Link from 'next/link';
import { ArrowLeft, ListChecks } from 'lucide-react';

type AskHeaderProps = {
  goal: string;
  title: string;
};

export function AskHeader({ goal, title }: AskHeaderProps) {
  return (
    <section className="liquid-surface liquid-edge-highlight block p-6 sm:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link
            href={`/plan?goal=${encodeURIComponent(goal)}`}
            className="liquid-button-secondary inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm"
          >
            <ArrowLeft className="h-4 w-4" />
            返回方案页
          </Link>
          <Link
            href={`/progress?goal=${encodeURIComponent(goal)}`}
            className="liquid-button-ghost inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm"
          >
            <ListChecks className="h-4 w-4" />
            返回进度页
          </Link>
        </div>
        <span className="liquid-chip inline-flex">
          轻量 AILINES AI 问答已开启。
        </span>
      </div>

      <div className="mt-8">
        <p className="text-sm font-semibold text-[var(--ailines-cyan)]">当前学习目标：{goal}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--ailines-text)] sm:text-4xl lg:text-5xl">
          {title}
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-8 text-[var(--ailines-muted)] sm:text-lg">
          遇到安装、注册、环境配置等问题，可以先在这里快速提问。
        </p>
      </div>
    </section>
  );
}
