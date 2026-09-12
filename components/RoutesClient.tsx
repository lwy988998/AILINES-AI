'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { BookOpen, MessageCircle, PlayCircle, Trash2 } from 'lucide-react';
import { getSavedRoutes, removeSavedRoute, SavedRoute } from '@/lib/savedRoutesStorage';
import { LiquidEmptyState } from '@/components/ui/liquid-empty-state';

function formatDate(value: string) {
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(value));
  } catch {
    return value;
  }
}

export function RoutesClient() {
  const [routes, setRoutes] = useState<SavedRoute[]>([]);

  useEffect(() => {
    setRoutes(getSavedRoutes());
  }, []);

  function removeRoute(routeId: string) {
    if (!confirm('确定要删除这条路线吗？')) {
      return;
    }

    setRoutes(removeSavedRoute(routeId));
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <section className="liquid-surface p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--ailines-cyan)]">本地保存</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[var(--ailines-text)] sm:text-4xl lg:text-5xl">我的路线</h1>
        <p className="mt-4 max-w-3xl text-base leading-8 text-[var(--ailines-muted)] sm:text-lg">
          这里展示你保存过的学习路线。当前为本地演示数据，登录后可跨设备同步。
        </p>
      </section>

      {routes.length === 0 ? (
        <LiquidEmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title="还没有保存路线"
          description="回到首页输入学习目标，生成并保存你的第一条路线。"
          action={
            <Link href="/" className="liquid-button inline-flex min-h-11 items-center justify-center px-5 text-sm">
              去生成路线
            </Link>
          }
        />
      ) : (
        <section className="grid gap-4 lg:grid-cols-2">
          {routes.map((route) => (
            <article key={route.id} className="liquid-surface p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="break-words text-xs font-semibold uppercase tracking-[0.2em] text-[var(--ailines-cyan)]">{route.goal}</p>
                  <h2 className="mt-3 break-words text-xl font-semibold tracking-tight text-[var(--ailines-text)] sm:text-2xl">{route.title}</h2>
                  <p className="mt-3 break-words text-sm leading-6 text-[var(--ailines-muted)]">学习目标：{route.goal}</p>
                  <p className="break-words text-sm leading-6 text-[var(--ailines-muted)]">更新时间：{formatDate(route.updatedAt)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => removeRoute(route.id)}
                  className="liquid-button-danger inline-flex h-10 w-10 shrink-0"
                  aria-label="删除路线"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                <Link
                  href={route.planUrl}
                  className="liquid-button-secondary inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm"
                >
                  <BookOpen className="h-4 w-4" />
                  查看方案
                </Link>
                <Link
                  href={route.progressUrl}
                  className="liquid-button inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm"
                >
                  <PlayCircle className="h-4 w-4" />
                  继续学习
                </Link>
                <Link
                  href={route.askUrl}
                  className="liquid-button-ghost inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm"
                >
                  <MessageCircle className="h-4 w-4" />
                  问 AILINES AI
                </Link>
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
