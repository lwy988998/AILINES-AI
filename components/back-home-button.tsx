'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function BackHomeButton() {
  const pathname = usePathname();

  if (pathname === '/') {
    return null;
  }

  return (
    <Link href="/" className="ail-header-ghost inline-flex shrink-0 text-sm">
      <span aria-hidden="true">←</span>
      <span className="ml-1 hidden sm:inline">返回首页</span>
      <span className="ml-1 sm:hidden">首页</span>
    </Link>
  );
}
