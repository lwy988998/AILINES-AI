'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { SafeUser } from '@/lib/auth/currentUser';
import { getMembershipLabel } from '@/lib/membership/tiers';

export function AuthStatus({
  user,
  variant = 'desktop',
}: {
  user: SafeUser | null;
  variant?: 'desktop' | 'mobile';
}) {
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const isMobile = variant === 'mobile';
  const linkClass = isMobile ? 'ail-header-link ail-header-link-block flex' : 'ail-header-link inline-flex';

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.refresh();
      window.dispatchEvent(new Event('ailines-course-history-updated'));
    } finally {
      setIsLoggingOut(false);
    }
  }

  if (!user) {
    return (
      <div className={isMobile ? 'flex flex-col gap-1' : 'flex min-w-0 flex-wrap items-center gap-1 sm:gap-2'}>
        <a href="/login" className={linkClass}>
          登录
        </a>
        <a
          href="/register"
          className={
            isMobile
              ? 'ail-header-cta ail-header-link-block mt-1 flex justify-center text-sm'
              : 'ail-header-cta inline-flex'
          }
        >
          注册
        </a>
      </div>
    );
  }

  return (
    <div
      className={
        isMobile
          ? 'flex flex-col items-stretch gap-1.5 pt-1'
          : 'flex min-w-0 flex-wrap items-center justify-start gap-1 sm:flex-nowrap sm:justify-end sm:gap-2'
      }
    >
      <span className="ail-header-chip inline-flex truncate text-xs" title={user.email}>
        {user.name || user.email}
      </span>
      <span className="ail-header-tier inline-flex text-xs">{getMembershipLabel(user.membershipTier)}</span>
      <button
        type="button"
        onClick={handleLogout}
        disabled={isLoggingOut}
        className={`${linkClass} disabled:cursor-not-allowed disabled:opacity-60`}
      >
        {isLoggingOut ? '退出中' : '退出'}
      </button>
    </div>
  );
}
