'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { getOrCreateAnonymousId } from '@/lib/anonymousId';

function getRedirectTarget() {
  if (typeof window === 'undefined') return '/';
  const value = new URLSearchParams(window.location.search).get('redirect') || '/';
  return value.startsWith('/') && !value.startsWith('//') ? value : '/';
}

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, anonymousId: getOrCreateAnonymousId() }),
      });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error || '邮箱或密码不正确，请重新输入。');
      window.dispatchEvent(new Event('ailines-course-history-updated'));
      router.push(getRedirectTarget());
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : '邮箱或密码不正确，请重新输入。');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="liquid-surface-strong liquid-edge-highlight w-full p-6 md:p-7"
    >
      <h1 className="text-center text-2xl font-bold tracking-tight text-[var(--ailines-text)]">欢迎回来</h1>
      <p className="mt-2 text-center text-sm leading-6 text-[var(--ailines-muted)]">
        登录后会自动绑定当前浏览器里的历史课堂和学习进度。
      </p>

      <div className="mt-6 space-y-4 text-left">
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-[var(--ailines-muted)]" htmlFor="email">
            邮箱
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            placeholder="you@example.com"
            className="liquid-input"
          />
        </div>
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-[var(--ailines-muted)]" htmlFor="password">
            密码
          </label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            placeholder="请输入密码"
            className="liquid-input"
          />
        </div>
      </div>

      {error ? <p className="liquid-alert-danger mt-4 text-sm font-medium">{error}</p> : null}

      <button
        type="submit"
        disabled={isSubmitting}
        className="liquid-button mt-6 w-full py-3 text-sm disabled:cursor-not-allowed"
      >
        {isSubmitting ? '登录中…' : '登录'}
      </button>

      <p className="mt-4 text-center text-sm text-[var(--ailines-muted)]">
        没有账号？{' '}
        <Link href="/register" className="font-semibold text-[var(--ailines-cyan)] hover:underline">
          注册
        </Link>
      </p>
    </form>
  );
}
