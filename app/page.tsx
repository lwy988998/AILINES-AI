import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import { GoalForm } from '@/components/goal-form';
import { SiteHeader } from '@/components/site-header';
import { getCurrentUser } from '@/lib/auth/currentUser';

export const metadata: Metadata = {
  title: 'AILINES AI - 把学习目标变成可执行课程',
  description: 'AILINES AI 帮你从学习目标生成课程路线、阶段任务、微课程讲解、练习测验和学习进度，让 AI 规划真正变成可持续学习。',
};

const capabilityNotes = [
  ['课程路线', '把目标拆成阶段和任务'],
  ['微课程', '每个知识点都有讲解、练习和小测'],
  ['进度记录', '下次回到我的课堂继续学习'],
];

export default async function HomePage() {
  const user = await getCurrentUser();

  return (
    <main className="liquid-page mobile-app-page">
      <SiteHeader />

      <section className="relative mx-auto flex min-h-[calc(100dvh-4.5rem)] w-full max-w-6xl flex-col items-center px-4 pb-12 pt-6 text-center md:min-h-[calc(100dvh-5.5rem)] md:px-6 md:pt-12 lg:px-8 xl:max-w-7xl">
        {/* 移动端：logo 放大并垂直居中于屏幕中部；桌面端保持原布局 */}
        <div className="flex w-full flex-1 flex-col items-center justify-center md:w-auto md:flex-none">
          <div className="relative inline-flex items-center justify-center">
            {/* 衬托光在最底层（z-index:0），Logo 在其上（z-index:2）——任何光都不覆盖 Logo。
                光的尺寸用 % 跟随 Logo，各断点自动等比缩放。 */}
            <span aria-hidden="true" className="liquid-hero-halo" />
            <Image
              src="/ailines-logo-transparent.png"
              alt="AILINES AI Logo"
              width={1024}
              height={776}
              priority
              className="liquid-logo relative z-[2] h-36 w-auto max-w-full object-contain animate-slide-up md:h-44 lg:h-52"
            />
          </div>
          <p
            className="mt-3 hidden max-w-2xl break-words text-base leading-7 text-[var(--ailines-text)] animate-slide-up md:mt-4 md:block md:text-lg md:leading-8"
            style={{ animationDelay: '80ms' }}
          >
            把学习目标变成可以一步步完成的课程。
          </p>
          <p
            className="mt-2 hidden max-w-2xl break-words text-sm leading-6 text-[var(--ailines-muted)] animate-slide-up md:mt-3 md:block md:text-base"
            style={{ animationDelay: '130ms' }}
          >
            输入你想学习的内容，AILINES AI 会生成课程路线、学习任务、微课程和进度记录。
          </p>
        </div>

        {/* 移动端：对话框（GoalForm）排到最底部，按钮行在其上方；桌面端保持原顺序 */}
        <div
          className="relative order-3 mt-5 w-full max-w-3xl animate-slide-up md:order-none md:mt-8 md:max-w-4xl xl:max-w-5xl"
          style={{ animationDelay: '180ms' }}
        >
          {/* 青紫折射光源：让 GoalForm 的玻璃有东西可以折射 */}
          <span aria-hidden="true" className="liquid-bloom-accent" />
          <GoalForm />
        </div>

        {/* 移动端极简：隐藏注册/会员按钮行，桌面端保持原样 */}
        <div className="order-2 mt-5 hidden flex-wrap items-center justify-center gap-2 text-sm font-semibold md:order-none md:flex md:gap-3">
          {user ? (
            <Link href="/my-courses" className="liquid-button-ghost inline-flex min-h-10 px-4 text-sm">
              继续我的课堂
            </Link>
          ) : (
            <Link href="/register" className="liquid-button-ghost inline-flex min-h-10 px-4 text-sm">
              注册体验
            </Link>
          )}
          <Link href="/membership" className="ail-header-link inline-flex text-sm">
            会员能力
          </Link>
        </div>

        <div className="stagger-fade mt-7 hidden w-full max-w-5xl grid-cols-1 gap-3 text-left md:grid md:grid-cols-3 xl:max-w-6xl">
          {capabilityNotes.map(([title, description]) => (
            <div key={title} className="liquid-surface-soft liquid-surface-card liquid-edge-highlight min-w-0 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ailines-text)]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--ailines-cyan)]" />
                {title}
              </div>
              <p className="mt-2 break-words text-sm leading-6 text-[var(--ailines-muted)]">{description}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
