import Link from 'next/link';
import { ShieldAlert, ShieldQuestion } from 'lucide-react';
import { AdminDashboardClient } from '@/components/admin/AdminDashboardClient';
import { SiteHeader } from '@/components/site-header';
import { LiquidEmptyState } from '@/components/ui/liquid-empty-state';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { isAdminUser } from '@/lib/admin';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const user = await getCurrentUser();
  const isAdmin = isAdminUser(user);

  if (!user) {
    return (
      <main className="liquid-page mobile-app-page">
        <SiteHeader />
        <section className="mx-auto flex min-h-[calc(100dvh-6rem)] w-full max-w-xl flex-col items-center justify-center px-4 py-16 text-center sm:px-6">
          <LiquidEmptyState
            icon={<ShieldQuestion className="h-5 w-5" />}
            title="请先登录管理员账号"
            description="管理员后台仅对已授权的管理员账号开放。"
            action={
              <Link href="/login" className="liquid-button inline-flex min-h-11 px-5 text-sm">
                去登录
              </Link>
            }
          />
        </section>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="liquid-page mobile-app-page">
        <SiteHeader />
        <section className="mx-auto flex min-h-[calc(100dvh-6rem)] w-full max-w-xl flex-col items-center justify-center px-4 py-16 text-center sm:px-6">
          <LiquidEmptyState
            icon={<ShieldAlert className="h-5 w-5" />}
            title="你没有访问管理员后台的权限"
            description="请确认当前账号已获得管理员访问权限。"
            action={
              <Link href="/" className="liquid-button-secondary inline-flex min-h-11 px-5 text-sm">
                返回首页
              </Link>
            }
          />
        </section>
      </main>
    );
  }

  return (
    <main className="liquid-page liquid-page-admin mobile-app-page">
      <SiteHeader />
      <section className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="mb-7 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--ailines-cyan)]">
              Admin
            </p>
            <h1 className="mt-2 break-words text-2xl font-bold tracking-tight text-[var(--ailines-text)] sm:text-4xl">
              管理员后台
            </h1>
            <p className="mt-3 max-w-2xl break-words text-sm leading-6 text-[var(--ailines-muted)] sm:text-base">
              管理用户、课程与会员状态。页面仅展示必要信息。
            </p>
          </div>
          <Link
            href="/"
            className="liquid-button-secondary inline-flex w-fit min-h-11 px-5 text-sm"
          >
            返回首页
          </Link>
        </div>
        <AdminDashboardClient />
      </section>
    </main>
  );
}
