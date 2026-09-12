import Link from 'next/link';
import { Network } from 'lucide-react';
import { LiquidEmptyState } from '@/components/ui/liquid-empty-state';
import { isGenericCourseText } from '@/lib/courseDomainQuality';
import { buildUnavailableCourseContentNotice } from '@/lib/courseContentQuality';
import type { CourseMindMap, MindMapNode, RoadmapStage } from '@/lib/mockPlan';

type CourseMindMapProps = {
  mindMap?: CourseMindMap;
  phases?: RoadmapStage[];
  title?: string;
  description?: string;
  goal?: string;
  mode?: 'lite' | 'deep';
};

function slug(value: string, fallback: string) {
  const ascii = value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return ascii || fallback;
}

function isNonEmptyText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function mindMapFromPhases(phases?: RoadmapStage[]): CourseMindMap {
  const safePhases = Array.isArray(phases) ? phases : [];
  return {
    title: '课程知识结构',
    nodes: safePhases.length
      ? [
          {
            id: 'root',
            label: '课程知识结构',
            children: safePhases.slice(0, 6).map((phase, index) => {
              const phaseId = slug(phase.name || '', `phase-${index + 1}`);
              const sourceChildren = Array.isArray(phase.steps) && phase.steps.length > 0
                ? phase.steps.map((step) => step.title.replace(/^第\s*\d+\s*步[:：]?\s*/, ''))
                : [...(Array.isArray(phase.tasks) ? phase.tasks : []), phase.output, phase.checkpoint];

              return {
                id: phaseId,
                label: phase.name || `阶段 ${index + 1}`,
                children: sourceChildren
                  .filter(isNonEmptyText)
                  .filter((label) => !isGenericCourseText(label))
                  .slice(0, 5)
                  .map((label, childIndex) => ({ id: `${phaseId}-${childIndex + 1}`, label })),
              };
            }).filter((node) => isNonEmptyText(node.label) && !isGenericCourseText(node.label) && node.children.length > 0),
          },
        ]
      : [],
  };
}

function sanitizeNode(node: MindMapNode): MindMapNode | null {
  if (!isNonEmptyText(node.label) || isGenericCourseText(node.label)) return null;
  const children = Array.isArray(node.children) ? node.children.map(sanitizeNode).filter((item): item is MindMapNode => Boolean(item)) : undefined;
  return { ...node, children };
}

function normalizeNodes(mindMap?: CourseMindMap, phases?: RoadmapStage[]) {
  const source = mindMap && Array.isArray(mindMap.nodes) && mindMap.nodes.length > 0 ? mindMap : mindMapFromPhases(phases);
  return {
    title: source.title || '课程知识结构',
    nodes: source.nodes.map(sanitizeNode).filter((node): node is MindMapNode => Boolean(node)),
  };
}

function nodeClasses(depth: number) {
  if (depth === 0) {
    return 'liquid-surface-strong liquid-edge-highlight text-[var(--ailines-text)]';
  }

  if (depth === 1) {
    return 'liquid-surface text-[var(--ailines-cyan)]';
  }

  return 'liquid-surface-soft text-[var(--ailines-muted)]';
}

function NodeCard({ node, depth = 0 }: { node: MindMapNode; depth?: number }) {
  const children = Array.isArray(node.children) ? node.children.filter((child) => isNonEmptyText(child.label)) : [];
  const isRoot = depth === 0;
  const isPhase = depth === 1;

  return (
    <div className="min-w-0">
      <div className={`interactive-card relative min-w-0 break-words px-4 py-3 text-sm font-semibold ${nodeClasses(depth)} ${isRoot ? 'mx-auto max-w-xl text-center text-base sm:text-lg' : ''}`}>
        {node.label || '知识点'}
      </div>

      {children.length > 0 ? (
        <div className={isRoot ? 'relative mt-6' : 'relative mt-3 pl-5'}>
          {isRoot ? <div className="absolute left-1/2 top-0 hidden h-6 w-px -translate-x-1/2 -translate-y-6 bg-cyan-300/25 lg:block" /> : <div className="absolute left-0 top-0 h-full w-px bg-cyan-300/25" />}
          <div className={isRoot ? 'grid gap-4 lg:grid-cols-3' : 'space-y-3'}>
            {children.map((child, index) => (
              <div key={child.id || `${node.id}-${index}`} className="relative min-w-0">
                {isRoot ? (
                  <span className="absolute left-1/2 top-0 hidden h-4 w-px -translate-x-1/2 -translate-y-4 bg-cyan-300/25 lg:block" />
                ) : (
                  <span className="absolute -left-5 top-6 h-px w-5 bg-cyan-300/25" />
                )}
                <div className={isPhase ? 'liquid-surface-soft p-3' : ''}>
                  <NodeCard node={child} depth={depth + 1} />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function CourseMindMap({ mindMap, phases, title = '课程思维导图', description = '从整体结构理解知识点之间的关系。', goal, mode = 'deep' }: CourseMindMapProps) {
  const prepared = normalizeNodes(mindMap, phases);
  const nodes = prepared.nodes.length > 0 ? prepared.nodes : mindMapFromPhases(phases).nodes;

  if (nodes.length === 0) {
    const retryHref = goal ? `/plan?goal=${encodeURIComponent(goal)}&mode=${mode}&forcePlan=1&retry=${Date.now()}` : '/';
    return (
      <section className="min-w-0">
        <LiquidEmptyState
          icon={<Network className="h-5 w-5" />}
          title="知识结构图暂未生成完成"
          description={buildUnavailableCourseContentNotice('这张知识结构图')}
          action={
            <Link href={retryHref} className="liquid-button inline-flex min-h-11 items-center justify-center px-5 text-sm">重新生成课程</Link>
          }
        />
      </section>
    );
  }

  return (
    <section className="liquid-surface min-w-0 p-4 sm:p-8">
      <div className="mb-6">
        <p className="flex items-center gap-2 text-sm font-semibold text-[var(--ailines-cyan)]"><Network className="h-4 w-4" />知识结构图</p>
        <h2 className="mt-2 break-words text-2xl font-semibold tracking-tight text-[var(--ailines-text)]">{title}</h2>
        <p className="mt-3 break-words text-sm leading-6 text-[var(--ailines-muted)]">{description}</p>
      </div>
      <div className="liquid-panel min-w-0 overflow-hidden p-4 sm:p-6">
        <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="break-words text-sm font-semibold text-[var(--ailines-muted)]">{prepared.title}</p>
          <div className="flex flex-wrap gap-2 text-xs font-semibold">
            <span className="liquid-chip liquid-chip-active inline-flex">课程</span>
            <span className="liquid-chip inline-flex">阶段</span>
            <span className="liquid-chip inline-flex">知识点</span>
          </div>
        </div>
        <div className="min-w-0 space-y-8">
          {nodes.map((node, index) => <NodeCard key={node.id || `root-${index}`} node={node} />)}
        </div>
      </div>
    </section>
  );
}
