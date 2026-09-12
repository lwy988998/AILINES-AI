'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { getOrCreateAnonymousId } from '@/lib/anonymousId';

export function RegisterForm() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('两次输入的密码不一致');
      return;
    }
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, anonymousId: getOrCreateAnonymousId() }),
      });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error || '注册未完成，请检查信息后重试。');
      window.dispatchEvent(new Event('ailines-course-history-updated'));
      router.push('/');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : '注册未完成，请检查信息后重试。');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="liquid-surface-strong liquid-edge-highlight w-full p-6 md:p-7"
    >
      <h1 className="text-center text-2xl font-bold tracking-tight text-[var(--ailines-text)]">创建账号</h1>
      <p className="mt-2 text-center text-sm leading-6 text-[var(--ailines-muted)]">
        只需要邮箱和密码。注册后会自动关联当前浏览器里的历史课堂和学习进度。
      </p>

      <div className="mt-6 space-y-4 text-left">
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-[var(--ailines-muted)]" htmlFor="name">
            昵称（可选）
          </label>
          <input
            id="name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="怎么称呼你"
            className="liquid-input"
          />
        </div>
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
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            minLength={6}
            placeholder="至少 6 位"
            className="liquid-input"
          />
        </div>
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-[var(--ailines-muted)]" htmlFor="confirmPassword">
            确认密码
          </label>
          <input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            required
            minLength={6}
            placeholder="再输入一次"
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
        {isSubmitting ? '注册中…' : '注册'}
      </button>

      <p className="mt-4 text-center text-sm text-[var(--ailines-muted)]">
        已有账号？{' '}
        <Link href="/login" className="font-semibold text-[var(--ailines-cyan)] hover:underline">
          去登录
        </Link>
      </p>
    </form>
  );
}
