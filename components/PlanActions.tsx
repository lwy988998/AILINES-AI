'use client';

import Link from 'next/link';
import { Bookmark, MessageCircle, PlayCircle } from 'lucide-react';
import { saveRoute } from '@/lib/savedRoutesStorage';

type PlanActionsProps = {
  goal: string;
  title?: string;
  mode?: 'lite' | 'deep';
  courseId?: string;
  anonymousId?: string;
};

export function PlanActions({ goal, title, mode = 'deep', courseId, anonymousId }: PlanActionsProps) {
  const encodedGoal = encodeURIComponent(goal);
  const encodedMode = encodeURIComponent(mode);
  const courseQuery = `${courseId ? `&courseId=${encodeURIComponent(courseId)}` : ''}${anonymousId ? `&anonymousId=${encodeURIComponent(anonymousId)}` : ''}`;

  return (
    <div className="liquid-toolbar mobile-button-stack mt-8 flex flex-col gap-3 p-4 sm:p-5 md:flex-row md:items-center md:justify-end">
      <button
        type="button"
        onClick={() => {
          const result = saveRoute(goal, title);
          alert(result.status === 'updated' ? '路线已更新到我的路线' : '已保存到我的路线');
        }}
        className="liquid-button-secondary inline-flex min-h-12 items-center justify-center gap-2 px-5 text-sm"
      >
        <Bookmark className="h-4 w-4" />
        保存路线
      </button>
      <Link
        href={`/ask?goal=${encodedGoal}&mode=${encodedMode}`}
        className="liquid-button-secondary inline-flex min-h-12 items-center justify-center gap-2 px-5 text-sm"
      >
        <MessageCircle className="h-4 w-4" />
        问 AILINES AI
      </Link>
      <Link
        href={`/progress?goal=${encodedGoal}&mode=${encodedMode}${courseQuery}`}
        className="liquid-button inline-flex min-h-12 items-center justify-center gap-2 px-5 text-sm"
      >
        <PlayCircle className="h-4 w-4" />
        开始执行
      </Link>
    </div>
  );
}
