import Link from 'next/link';
import { Compass } from 'lucide-react';
import { SiteHeader } from '@/components/site-header';

export const metadata = {
  title: '找不到页面 - AILINES AI',
};

export default function NotFound() {
  return (
    <main className="liquid-page mobile-app-page">
      <SiteHeader />
      <section className="relative mx-auto flex min-h-[calc(100dvh-6rem)] w-full max-w-xl flex-col items-center justify-center px-4 py-16 text-center sm:px-6">
        <div className="liquid-surface liquid-edge-highlight w-full p-8 md:p-10">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/5 text-[var(--ailines-cyan)]">
            <Compass className="h-5 w-5" />
          </span>
          <p className="mt-5 text-sm font-semibold tracking-[0.18em] text-[var(--ailines-cyan)]">
            AILINES AI
          </p>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[var(--ailines-text)] md:text-3xl">
            这里没有课程
          </h1>
          <p className="mt-3 text-sm leading-6 text-[var(--ailines-muted)]">
            这个地址可能已经失效，或者你输入的内容有误。
          </p>
          <div className="mt-7 flex flex-col items-stretch justify-center gap-2.5 sm:flex-row sm:items-center">
            <Link href="/" className="liquid-button inline-flex min-h-11 px-5 text-sm">
              返回首页
            </Link>
            <Link href="/my-courses" className="liquid-button-secondary inline-flex min-h-11 px-5 text-sm">
              我的课堂
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
