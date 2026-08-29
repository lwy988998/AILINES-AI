'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function BackHomeButton() {
  const pathname = usePathname();

  if (pathname === '/') {
    return null;
  }

  return (
    <Link
      href="/"
      className="inline-flex min-h-9 shrink-0 items-center rounded-full border border-slate-200 bg-white/80 px-2.5 py-1.5 text-sm font-medium text-slate-700 shadow-sm transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-300 sm:px-3"
    >
      <span aria-hidden="true">←</span>
      <span className="ml-1 hidden sm:inline">返回首页</span>
      <span className="ml-1 sm:hidden">首页</span>
    </Link>
  );
}
