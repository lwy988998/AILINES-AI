import Link from 'next/link';
import { ArrowRight, MapPin, TrendingUp } from 'lucide-react';
import type { CourseProgressSummary } from '@/lib/course/courseProgressRepository';

type CourseProgressBannerProps = {
  progress: CourseProgressSummary;
};

function getLocationText(progress: CourseProgressSummary) {
  if (progress.lastTopicTitle) return `最近学习：${progress.lastTopicTitle}`;
  if (progress.lastPhaseName) return `最近学习：${progress.lastPhaseName}`;
  if (progress.lastPageType) return `最近访问：${progress.lastPageType}`;
  return '还没有记录最近学习位置';
}

export function CourseProgressBanner({ progress }: CourseProgressBannerProps) {
  const continueHref = progress.lastVisitedUrl || `/progress?courseId=${encodeURIComponent(progress.courseId)}`;

  return (
    <section className="liquid-surface liquid-surface-card liquid-edge-highlight grid gap-4 p-5 sm:p-6 lg:grid-cols-[1fr_auto] lg:items-center">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-sm font-semibold text-[var(--ailines-cyan)]">
          <TrendingUp className="h-4 w-4" />
          课程进度：{progress.overallPercent}%
        </p>
        <div className="liquid-progress mt-3">
          <div className="liquid-progress-fill soft-progress-fill" style={{ width: `${progress.overallPercent}%` }} />
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm font-medium text-[var(--ailines-muted)]">
          <span>已完成 {progress.completedCount} / {progress.totalCount} 项</span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-[var(--ailines-cyan)]" />
            {getLocationText(progress)}
          </span>
        </div>
      </div>
      {progress.lastVisitedUrl ? (
        <Link href={continueHref} className="liquid-button inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm">
          继续上次学习
          <ArrowRight className="h-4 w-4" />
        </Link>
      ) : null}
    </section>
  );
}
