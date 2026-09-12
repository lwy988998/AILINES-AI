'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Loader2, Trash2, X } from 'lucide-react';
import { getOrCreateAnonymousId } from '@/lib/anonymousId';
import {
  buildHistoryHref,
  getCourseHistory,
  removeCourseHistoryItem,
  type CourseHistoryItem,
} from '@/lib/courseHistory';
import { log } from '@/lib/log';

type ApiCourseItem = {
  id: string;
  goal: string;
  mode: 'lite' | 'deep';
  title: string;
  summary?: string | null;
  updatedAt: string;
  href: string;
  progress?: {
    overallPercent?: number;
    completedCount?: number;
    totalCount?: number;
    lastVisitedUrl?: string | null;
  };
};

function getModeLabel(mode: CourseHistoryItem['mode']) {
  return mode === 'lite' ? '快速规划' : '深度 AILINES AI 规划';
}

function formatHistoryTime(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();

  if (diffMs >= 0 && diffMs < 60 * 1000) {
    return '刚刚';
  }

  const isToday = date.toDateString() === now.toDateString();
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  const hour = `${date.getHours()}`.padStart(2, '0');
  const minute = `${date.getMinutes()}`.padStart(2, '0');

  return isToday ? `今天 ${hour}:${minute}` : `${year}-${month}-${day} ${hour}:${minute}`;
}

function apiCourseToHistoryItem(item: ApiCourseItem): CourseHistoryItem {
  return {
    id: item.id,
    goal: item.goal,
    mode: item.mode,
    title: item.title,
    href: item.href || buildHistoryHref(item.id),
    createdAt: item.updatedAt,
    updatedAt: item.updatedAt,
    progress: item.progress ? {
      overallPercent: typeof item.progress.overallPercent === 'number' ? item.progress.overallPercent : 0,
      completedCount: typeof item.progress.completedCount === 'number' ? item.progress.completedCount : 0,
      totalCount: typeof item.progress.totalCount === 'number' ? item.progress.totalCount : 0,
      lastVisitedUrl: item.progress.lastVisitedUrl || null,
    } : undefined,
  };
}

export function CourseHistoryButton() {
  const pathname = usePathname();
  const containerRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [history, setHistory] = useState<CourseHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [usingLocalFallback, setUsingLocalFallback] = useState(false);

  function loadLocalFallback() {
    setHistory(getCourseHistory().slice(0, 5));
    setUsingLocalFallback(true);
  }

  async function refreshHistory() {
    const anonymousId = getOrCreateAnonymousId();
    if (!anonymousId) {
      loadLocalFallback();
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch(`/api/courses?anonymousId=${encodeURIComponent(anonymousId)}&limit=5`, { cache: 'no-store' });
      if (!response.ok) throw new Error('history api failed');
      const data = await response.json() as { courses?: ApiCourseItem[] };
      const courses = Array.isArray(data.courses) ? data.courses : [];
      setHistory(courses.slice(0, 5).map(apiCourseToHistoryItem));
      setUsingLocalFallback(false);
    } catch (error) {
      log.warn('Course history API failed; using local history fallback.', error instanceof Error ? error.message : 'unknown');
      loadLocalFallback();
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    refreshHistory();
  }, []);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    refreshHistory();

    function handlePointerDown(event: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    function handleHistoryChange() {
      refreshHistory();
    }

    window.addEventListener('storage', handleHistoryChange);
    window.addEventListener('ailines-course-history-updated', handleHistoryChange);
    return () => {
      window.removeEventListener('storage', handleHistoryChange);
      window.removeEventListener('ailines-course-history-updated', handleHistoryChange);
    };
  }, []);

  if (pathname !== '/') {
    return null;
  }

  async function handleRemove(id: string) {
    const anonymousId = getOrCreateAnonymousId();
    const localAfterDelete = removeCourseHistoryItem(id);

    if (usingLocalFallback || id.startsWith('legacy:')) {
      setHistory(localAfterDelete);
      return;
    }

    try {
      const response = await fetch(`/api/courses/${encodeURIComponent(id)}${anonymousId ? `?anonymousId=${encodeURIComponent(anonymousId)}` : ''}`, {
        method: 'DELETE',
      });
      if (!response.ok && response.status !== 404) throw new Error('delete failed');
      await refreshHistory();
    } catch (error) {
      log.warn('Course delete failed', error instanceof Error ? error.message : 'unknown');
      setHistory((current) => current.filter((item) => item.id !== id));
    }
  }

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        aria-expanded={isOpen}
        className="ail-header-ghost inline-flex shrink-0 whitespace-nowrap text-xs font-semibold sm:text-sm"
      >
        <span className="hidden sm:inline">历史课堂</span>
        <span className="sm:hidden">历史</span>
        <ChevronDown className={`h-3.5 w-3.5 transition ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen ? (
        <div className="ail-header-panel absolute left-0 top-full z-50 mt-2 max-h-[calc(100dvh-6rem)] w-[min(22rem,calc(100vw-2.5rem))] overflow-y-auto p-3 text-left">
          <div className="flex items-center justify-between gap-3 border-b border-[color:var(--ail-hdr-panel-border)] px-1 pb-3">
            <div>
              <p className="text-sm font-semibold text-[var(--ail-hdr-text)]">历史课堂</p>
              <p className="ail-header-muted mt-0.5 text-xs">最多显示最近 5 条课程{usingLocalFallback ? ' · 本地缓存' : ''}</p>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="关闭历史课堂"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--ail-hdr-link)] transition hover:bg-[var(--ail-hdr-link-hover-bg)] hover:text-[var(--ail-hdr-link-hover-text)] focus:outline-none focus:ring-2 focus:ring-[color:var(--ail-hdr-ring)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {isLoading ? (
            <div className="ail-header-panel-soft ail-header-muted mt-3 flex items-center justify-center gap-2 px-4 py-6 text-center text-sm font-medium">
              <Loader2 className="h-4 w-4 animate-spin" />
              正在加载历史课堂
            </div>
          ) : history.length === 0 ? (
            <div className="ail-header-panel-soft ail-header-muted mt-3 px-4 py-6 text-center text-sm font-medium">暂无历史课堂</div>
          ) : (
            <div className="mt-3 space-y-2">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="group flex min-w-0 flex-col gap-2 rounded-2xl border border-[color:var(--ail-hdr-panel-border)] bg-[var(--ail-hdr-panel-soft)] p-2 transition hover:border-[color:var(--ail-hdr-hover-border)] sm:flex-row sm:items-stretch"
                >
                  <Link
                    href={item.href}
                    onClick={() => setIsOpen(false)}
                    className="min-w-0 flex-1 rounded-xl p-1 focus:outline-none focus:ring-2 focus:ring-[color:var(--ail-hdr-ring)]"
                  >
                    <p className="truncate text-sm font-semibold text-[var(--ail-hdr-text)]">{item.title || item.goal}</p>
                    <p className="ail-header-muted mt-1 truncate text-xs">{item.goal}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-full bg-sky-500/15 px-2 py-1 font-medium text-sky-200">{getModeLabel(item.mode)}</span>
                      {item.legacy ? <span className="rounded-full bg-amber-500/15 px-2 py-1 font-medium text-amber-200">旧记录</span> : null}
                      {item.progress ? <span className="rounded-full bg-emerald-500/15 px-2 py-1 font-medium text-emerald-200">进度：{item.progress.overallPercent}%</span> : null}
                      <span className="ail-header-muted opacity-70">{formatHistoryTime(item.updatedAt)}</span>
                    </div>
                  </Link>
                  <div className="flex shrink-0 flex-row items-center justify-between gap-2 py-1 pr-1 sm:flex-col sm:items-end">
                    <div className="grid flex-1 grid-cols-2 gap-1.5 sm:flex sm:flex-col sm:items-end">
                      <Link
                        href={item.progress?.lastVisitedUrl || item.href}
                        onClick={() => setIsOpen(false)}
                        className="ail-header-cta inline-flex min-h-9 justify-center py-1.5 text-xs"
                      >
                        {item.legacy ? '重新生成' : '继续学习'}
                      </Link>
                      {!item.legacy ? (
                        <Link
                          href={item.href}
                          onClick={() => setIsOpen(false)}
                          className="ail-header-ghost inline-flex min-h-9 justify-center py-1.5 text-xs no-underline"
                        >
                          查看课程
                        </Link>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemove(item.id)}
                      aria-label={`删除历史课堂 ${item.title || item.goal}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--ail-hdr-link)] opacity-70 transition hover:bg-[var(--ail-hdr-danger-bg)] hover:text-[var(--ail-hdr-danger)] hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-[color:var(--ail-hdr-ring)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
