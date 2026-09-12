'use client';

import Link from 'next/link';
import { AlertTriangle, RotateCcw } from 'lucide-react';

/**
 * 全站错误边界。
 * 只展示友好的品牌文案，绝不暴露 stack / Next.js 原始错误 / 浏览器文案。
 * （digest 是错误哈希，可安全用于排查，不含实现细节。）
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="liquid-page mobile-app-page">
      <section className="relative mx-auto flex min-h-[100dvh] w-full max-w-xl flex-col items-center justify-center px-4 py-16 text-center sm:px-6">
        <div className="liquid-surface-strong liquid-edge-highlight w-full p-8 md:p-10">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-red-400/30 bg-red-500/15 text-red-200">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <p className="mt-5 text-sm font-semibold tracking-[0.18em] text-[var(--ailines-cyan)]">
            AILINES AI
          </p>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[var(--ailines-text)] md:text-3xl">
            页面暂时无法加载
          </h1>
          <p className="mt-3 text-sm leading-6 text-[var(--ailines-muted)]">
            你的学习数据是安全的。可以重试，或先回到首页继续。
          </p>

          <div className="mt-7 flex flex-col items-stretch justify-center gap-2.5 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={reset}
              className="liquid-button inline-flex min-h-11 px-5 text-sm"
            >
              <RotateCcw className="h-4 w-4" />
              重试
            </button>
            <Link href="/" className="liquid-button-secondary inline-flex min-h-11 px-5 text-sm">
              返回首页
            </Link>
          </div>

          {error.digest ? (
            <p className="mt-6 text-xs text-[var(--ailines-muted)] opacity-70">
              错误编号：{error.digest}
            </p>
          ) : null}
        </div>
      </section>
    </main>
  );
}
