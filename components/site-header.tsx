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

  // Liquid UI：同一份导航内容渲染两次（桌面行内 / 移动端整行），只改视觉不改行为。
  function renderNav(variant: 'desktop' | 'mobile') {
    const linkClass = variant === 'mobile' ? 'ail-header-link ail-header-link-block flex' : 'ail-header-link inline-flex';

    return (
      <>
        {user ? (
          <Link href="/my-courses" className={linkClass}>
            我的课堂
          </Link>
        ) : null}
        {isAdmin ? (
          <Link href="/admin" className={linkClass}>
            管理员后台
          </Link>
        ) : null}
        {navItems.map((item) => (
          <Link key={item.label} href={item.href} className={linkClass}>
            {item.label}
          </Link>
        ))}
        <AuthStatus user={user} variant={variant} />
      </>
    );
  }

  return (
    <header className="ail-header">
      <div className="ail-header-inner">
        <div className="flex min-w-0 items-center gap-1 sm:gap-2">
          <BackHomeButton />
          <Link
            href="/"
            className="shrink-0 whitespace-nowrap text-sm font-semibold tracking-tight text-[var(--ail-hdr-text)] sm:text-base md:text-lg"
          >
            AILINES AI
          </Link>
          {/* 极窄屏（<375px）放不下"历史课堂 + 登录 + 菜单"三件套，让历史课堂让位，保证登录入口清晰可点 */}
          <div className="shrink-0 max-[374px]:hidden">
            <CourseHistoryButton />
          </div>
        </div>

        <div className="flex min-w-0 shrink-0 items-center gap-1 sm:gap-1.5">
          <nav className="hidden min-w-0 items-center justify-end gap-0.5 text-sm font-medium md:flex lg:gap-1.5">
            {renderNav('desktop')}
          </nav>

          {/* 手机端登录按钮：未登录显示“登录”，已登录不显示。 */}
          {!user ? (
            <Link href="/login" className="ail-header-cta inline-flex shrink-0 text-xs sm:text-sm md:hidden">
              登录
            </Link>
          ) : null}

          <details className="group relative shrink-0 md:hidden">
            <summary
              aria-label="打开菜单"
              className="ail-header-icon-button inline-flex h-9 w-9 cursor-pointer list-none marker:hidden [&::-webkit-details-marker]:hidden"
            >
              <Menu className="h-4 w-4" />
            </summary>
            <nav className="ail-header-panel absolute right-0 top-full z-50 mt-2 flex w-[min(20rem,calc(100vw-2rem))] max-h-[calc(100dvh-6rem)] flex-col gap-1 overflow-y-auto p-2 text-sm font-medium">
              {renderNav('mobile')}
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
