import Link from 'next/link';
import { Menu } from 'lucide-react';
import { BackHomeButton } from './back-home-button';
import { CourseHistoryButton } from './course/CourseHistoryButton';
import { AuthStatus } from './auth/AuthStatus';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { isAdminUser } from '@/lib/admin';

const navItems = [
  { label: '会员', href: '/membership' },
];

export async function SiteHeader() {
  const user = await getCurrentUser();
  const isAdmin = isAdminUser(user);
  const navContent = (
    <>
      {user ? (
        <Link
          href="/my-courses"
          className="rounded-md px-2.5 py-2 transition hover:bg-sky-50 hover:text-sky-800 focus:outline-none focus:ring-2 focus:ring-sky-300"
        >
          我的课堂
        </Link>
      ) : null}
      {isAdmin ? (
        <Link
          href="/admin"
          className="rounded-md px-2.5 py-2 transition hover:bg-sky-50 hover:text-sky-800 focus:outline-none focus:ring-2 focus:ring-sky-300"
        >
          管理员后台
        </Link>
      ) : null}
      {navItems.map((item) => (
        <Link
          key={item.label}
          href={item.href}
          className="rounded-md px-2.5 py-2 transition hover:bg-sky-50 hover:text-sky-800 focus:outline-none focus:ring-2 focus:ring-sky-300"
        >
          {item.label}
        </Link>
      ))}
      <AuthStatus user={user} />
    </>
  );

  return (
    <header className="sticky top-0 z-30 w-full max-w-full border-b border-slate-200/70 bg-white/92 backdrop-blur-xl">
      <div className="mx-auto flex min-h-13 w-full max-w-7xl items-center justify-between gap-2 px-3 py-2 sm:min-h-16 md:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <BackHomeButton />
          <Link href="/" className="shrink-0 whitespace-nowrap text-base font-semibold tracking-tight text-sky-900 md:text-lg">
            AILINES AI
          </Link>
          {/* 极窄屏（<375px）放不下"历史课堂 + 登录 + 菜单"三件套，让历史课堂让位，保证登录入口清晰可点 */}
          <div className="shrink-0 max-[374px]:hidden">
            <CourseHistoryButton />
          </div>
        </div>
        <nav className="hidden min-w-0 flex-1 items-center justify-end gap-2 text-sm font-medium text-slate-600 md:flex lg:gap-4">
          {navContent}
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          {user ? null : (
            <Link
              href="/login"
              className="inline-flex min-h-9 items-center rounded-full border border-sky-200 bg-sky-50/80 px-3 py-1.5 text-sm font-semibold text-sky-800 shadow-sm transition hover:border-sky-300 hover:bg-sky-100 focus:outline-none focus:ring-2 focus:ring-sky-300 md:hidden"
            >
              登录
            </Link>
          )}
          <details className="group relative shrink-0 md:hidden">
            <summary className="list-none rounded-full border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm marker:hidden focus:outline-none focus:ring-2 focus:ring-sky-300 [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-1.5"><Menu className="h-4 w-4" />菜单</span>
            </summary>
            <nav className="fixed left-3 right-3 top-14 mt-2 flex max-h-[calc(100dvh-4rem)] flex-col gap-1 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 text-sm font-medium text-slate-700 shadow-xl shadow-slate-900/10 sm:left-auto sm:right-4 sm:w-[min(18rem,calc(100vw-1.5rem))] md:absolute md:right-0 md:top-full">
              {navContent}
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
