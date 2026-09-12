'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { GraduationCap, Users } from 'lucide-react';
import type { MembershipTier } from '@/lib/membership/tiers';
import { LiquidEmptyState } from '@/components/ui/liquid-empty-state';

const tiers: MembershipTier[] = ['free', 'pro', 'max'];

type Overview = { totalUsers: number; freeUsers: number; proUsers: number; maxUsers: number; totalCourses: number; recentUsers: number; recentCourses: number };
type AdminUser = { id: string; email: string; name: string | null; tier: MembershipTier; membershipStatus: string; createdAt: string; updatedAt: string; lastActiveAt: string; courseCount: number };
type AdminCourse = { id: string; title: string; goal: string; mode: string; status: string; ownerEmail: string | null; createdAt: string; updatedAt: string; planUrl: string };

function formatDate(value?: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(date);
}
function tierLabel(tier: string) { return tier === 'pro' ? 'Pro' : tier === 'max' ? 'Max' : 'Free'; }
function tierClass(tier: string) { return tier === 'pro' || tier === 'max' ? 'liquid-badge-pro' : 'liquid-badge-neutral'; }
async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : '请求失败，请稍后重试。');
  return data as T;
}

export function AdminDashboardClient() {
  const [stats, setStats] = useState<Overview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [courses, setCourses] = useState<AdminCourse[]>([]);
  const [query, setQuery] = useState('');
  const [tierFilter, setTierFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const usersUrl = useMemo(() => {
    const params = new URLSearchParams({ pageSize: '100' });
    if (query.trim()) params.set('q', query.trim());
    if (tierFilter) params.set('tier', tierFilter);
    return `/api/admin/users?${params.toString()}`;
  }, [query, tierFilter]);

  const loadData = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [overviewData, usersData, coursesData] = await Promise.all([
        fetchJson<{ stats: Overview }>('/api/admin/overview'),
        fetchJson<{ users: AdminUser[] }>(usersUrl),
        fetchJson<{ courses: AdminCourse[] }>('/api/admin/courses?pageSize=100'),
      ]);
      setStats(overviewData.stats); setUsers(usersData.users); setCourses(coursesData.courses);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : '加载失败，请稍后重试。');
    } finally { setLoading(false); }
  }, [usersUrl]);

  useEffect(() => { loadData(); }, [loadData]);

  async function updateTier(user: AdminUser, tier: MembershipTier) {
    if (user.tier === tier) return;
    if (!window.confirm(`确定要将 ${user.email} 设置为 ${tierLabel(tier)} 吗？`)) return;
    setSavingUserId(user.id); setNotice(''); setError('');
    try {
      const data = await fetchJson<{ user: AdminUser }>(`/api/admin/users/${encodeURIComponent(user.id)}/tier`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tier }) });
      setUsers((current) => current.map((item) => (item.id === user.id ? data.user : item)));
      setStats((current) => {
        if (!current) return current;
        const next = { ...current };
        if (user.tier === 'free') next.freeUsers -= 1; if (user.tier === 'pro') next.proUsers -= 1; if (user.tier === 'max') next.maxUsers -= 1;
        if (tier === 'free') next.freeUsers += 1; if (tier === 'pro') next.proUsers += 1; if (tier === 'max') next.maxUsers += 1;
        return next;
      });
      setNotice(`已将 ${user.email} 设置为 ${tierLabel(tier)}。`);
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : '更新失败，请稍后重试。'); }
    finally { setSavingUserId(null); }
  }

  const statCards = [['总用户数', stats?.totalUsers], ['Free 用户', stats?.freeUsers], ['Pro 用户', stats?.proUsers], ['Max 用户', stats?.maxUsers], ['总课程数', stats?.totalCourses], ['7 天新增课程', stats?.recentCourses]] as const;

  return <div className="space-y-6">
    <section className="stagger-fade grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">{statCards.map(([label, value]) => <div key={label} className="liquid-surface interactive-card min-w-0 p-4"><p className="text-xs font-medium text-[var(--ailines-muted)]">{label}</p><p className="mt-2 text-2xl font-semibold tracking-tight text-[var(--ailines-text)] sm:text-3xl">{loading && value == null ? '…' : value ?? 0}</p></div>)}</section>
    <section className="liquid-surface-soft min-w-0 p-4 sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between"><div><h2 className="text-xl font-semibold text-[var(--ailines-text)]">用户管理</h2><p className="mt-1 text-sm text-[var(--ailines-muted)]">仅展示必要的用户管理信息。</p></div><div className="flex flex-col gap-2 sm:flex-row sm:items-center"><div className="w-full sm:w-64"><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="按邮箱搜索" className="liquid-input text-sm" /></div><div className="w-full sm:w-40"><select value={tierFilter} onChange={(e) => setTierFilter(e.target.value)} className="liquid-select text-sm"><option value="">全部等级</option>{tiers.map((tier) => <option key={tier} value={tier}>{tierLabel(tier)}</option>)}</select></div><button onClick={loadData} className="liquid-button-secondary inline-flex min-h-11 items-center justify-center px-4 text-sm">重试/刷新</button></div></div>
      {notice ? <p className="liquid-alert-success mt-4 text-sm font-medium">{notice}</p> : null}{error ? <p className="liquid-alert-danger mt-4 text-sm font-medium">{error}</p> : null}
      <div className="liquid-surface overflow-hidden mt-5"><div className="hidden w-full overflow-x-auto lg:block"><table className="liquid-table min-w-full"><thead><tr><th>邮箱</th><th>名称</th><th>等级</th><th>注册时间</th><th>最近活跃</th><th>课程</th><th>操作</th></tr></thead><tbody>{users.map((user) => <tr key={user.id}><td className="font-medium text-[var(--ailines-text)]">{user.email}</td><td className="text-[var(--ailines-muted)]">{user.name || '—'}</td><td><span className={`liquid-badge inline-flex ${tierClass(user.tier)}`}>{tierLabel(user.tier)}</span></td><td className="whitespace-nowrap text-[var(--ailines-muted)]">{formatDate(user.createdAt)}</td><td className="whitespace-nowrap text-[var(--ailines-muted)]">{formatDate(user.lastActiveAt)}</td><td className="text-[var(--ailines-muted)]">{user.courseCount}</td><td><div className="flex flex-wrap gap-1.5">{tiers.map((tier) => <button key={tier} disabled={savingUserId === user.id || user.tier === tier} onClick={() => updateTier(user, tier)} className={user.tier === tier ? 'liquid-chip liquid-chip-active inline-flex' : tier === 'free' ? 'liquid-button-danger inline-flex min-h-9 items-center px-2.5 text-xs' : 'liquid-button-ghost inline-flex min-h-9 items-center px-2.5 text-xs'}>{tierLabel(tier)}</button>)}</div></td></tr>)}</tbody></table></div>
      <div className="divide-y divide-white/10 lg:hidden">{users.map((user) => <div key={user.id} className="min-w-0 space-y-3 p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="break-words font-semibold text-[var(--ailines-text)]">{user.email}</p><p className="break-words text-sm text-[var(--ailines-muted)]">{user.name || '未填写名称'} · {user.courseCount} 门课程</p></div><span className={`liquid-badge inline-flex shrink-0 ${tierClass(user.tier)}`}>{tierLabel(user.tier)}</span></div><p className="break-words text-xs text-[var(--ailines-muted)]">注册：{formatDate(user.createdAt)} · 活跃：{formatDate(user.lastActiveAt)}</p><div className="flex flex-wrap gap-2">{tiers.map((tier) => <button key={tier} disabled={savingUserId === user.id || user.tier === tier} onClick={() => updateTier(user, tier)} className={user.tier === tier ? 'liquid-chip liquid-chip-active inline-flex' : tier === 'free' ? 'liquid-button-danger inline-flex min-h-9 items-center px-3 text-xs' : 'liquid-button-ghost inline-flex min-h-9 items-center px-3 text-xs'}>设为 {tierLabel(tier)}</button>)}</div></div>)}</div>{!loading && users.length === 0 ? <LiquidEmptyState icon={<Users className="h-5 w-5" />} title="暂无匹配用户。" /> : null}{loading ? <div className="flex items-center justify-center gap-3 p-6 text-sm text-[var(--ailines-muted)]"><span className="liquid-pulse-dot" />正在加载用户与统计数据…</div> : null}</div>
    </section>
    <section className="liquid-surface-soft min-w-0 p-4 sm:p-6"><div className="mb-5"><h2 className="text-xl font-semibold text-[var(--ailines-text)]">课程管理</h2><p className="mt-1 text-sm text-[var(--ailines-muted)]">展示最近课程的概要信息。</p></div><div className="grid gap-3 lg:grid-cols-2">{courses.map((course) => <article key={course.id} className="liquid-surface interactive-card min-w-0 p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="break-words text-base font-semibold text-[var(--ailines-text)]">{course.title || course.goal}</h3><p className="mt-1 line-clamp-3 break-words text-sm text-[var(--ailines-muted)]">{course.goal}</p></div><span className="liquid-badge liquid-badge-neutral inline-flex shrink-0">{course.status || 'active'}</span></div><div className="mt-4 grid min-w-0 gap-2 break-words text-xs text-[var(--ailines-muted)] sm:grid-cols-2"><p>创建者：{course.ownerEmail || '匿名/未绑定'}</p><p>模式：{course.mode || '—'}</p><p>创建：{formatDate(course.createdAt)}</p><p>更新：{formatDate(course.updatedAt)}</p></div><Link href={course.planUrl} className="liquid-button-secondary mt-4 inline-flex min-h-10 items-center justify-center px-3 text-sm">查看课程</Link></article>)}</div>{!loading && courses.length === 0 ? <LiquidEmptyState icon={<GraduationCap className="h-5 w-5" />} title="暂无课程。" /> : null}</section>
  </div>;
}
