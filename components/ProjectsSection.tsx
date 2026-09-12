import { ClipboardCheck } from 'lucide-react';
import type { ProjectItem } from '@/lib/mockPlan';

type ProjectsSectionProps = {
  projects: ProjectItem[];
};

export function ProjectsSection({ projects }: ProjectsSectionProps) {
  return (
    <section className="liquid-surface min-w-0 p-5 sm:p-6 lg:p-8">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--ailines-cyan)]">项目实战路径</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--ailines-text)]">用作品验证学习成果</h2>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {projects.map((project) => (
          <article key={project.name} className="liquid-surface-soft min-w-0 p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <span className="liquid-chip inline-flex">{project.difficulty}</span>
              <span className="text-sm font-medium text-[var(--ailines-muted)]">{project.duration}</span>
            </div>
            <h3 className="break-words text-lg font-semibold text-[var(--ailines-text)]">{project.name}</h3>
            <div className="mt-4 space-y-4 break-words text-sm leading-6 text-[var(--ailines-muted)]">
              <div>
                <p className="font-semibold text-[var(--ailines-text)]">项目产出</p>
                <p className="mt-1">{project.output}</p>
              </div>
              <div>
                <p className="flex items-center gap-2 font-semibold text-[var(--ailines-text)]">
                  <ClipboardCheck className="h-4 w-4 text-[var(--ailines-cyan)]" />
                  验收标准
                </p>
                <p className="mt-1">{project.acceptance}</p>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
