import { ExternalLink } from 'lucide-react';
import type { ResourceItem } from '@/lib/mockPlan';

type ResourcesSectionProps = {
  resources: ResourceItem[];
};

export function ResourcesSection({ resources }: ResourcesSectionProps) {
  return (
    <section className="liquid-surface min-w-0 p-5 sm:p-6 lg:p-8">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--ailines-cyan)]">开源资源</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--ailines-text)]">先用免费资源建立能力闭环</h2>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {resources.map((resource) => (
          <article key={resource.name} className="liquid-surface-soft flex min-w-0 flex-col p-4 sm:p-5">
            <div className="flex flex-wrap gap-2">
              <span className="liquid-chip inline-flex">{resource.type}</span>
              <span className="liquid-chip inline-flex">{resource.difficulty}</span>
              <span className={`liquid-badge inline-flex ${resource.free ? 'liquid-badge-success' : 'liquid-badge-neutral'}`}>
                {resource.free ? '免费' : '付费'}
              </span>
            </div>
            <h3 className="mt-4 break-words text-lg font-semibold text-[var(--ailines-text)]">{resource.name}</h3>
            <p className="mt-2 flex-1 break-words text-sm leading-6 text-[var(--ailines-muted)]">{resource.description}</p>
            <a
              href={resource.href}
              target="_blank"
              rel="noreferrer"
              className="liquid-button-secondary mt-5 inline-flex min-h-11 items-center justify-center gap-2 break-words px-4 text-sm"
            >
              查看资源
              <ExternalLink className="h-4 w-4" />
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}
