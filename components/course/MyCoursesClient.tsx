'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, BookOpen, CheckCircle2, Clock3, GraduationCap, Loader2, LogIn, PlayCircle, Plus, RefreshCw, Sparkles, Trash2, UserPlus } from 'lucide-react';
import { AilinesGeneratingState } from '@/components/ui/AilinesGeneratingState';
import { LiquidEmptyState } from '@/components/ui/liquid-empty-state';
import { log } from '@/lib/log';

type CourseStatus = 'not_started' | 'learning' | 'completed';

type MyCourseItem = {
  id: string;
  title: string;
  goal: string;
  summary?: string | null;
  mode?: string | null;
  createdAt: string;
  updatedAt: string;
  lastStudiedAt?: string | null;
  lastLearningLabel?: string | null;
  progressPercent: number;
  completedCards: number;
  totalCards: number;
  status: CourseStatus;
  needsRegeneration?: boolean;
  continueUrl: string;
  planUrl: string;
};

type LoadState = 'loading' | 'ready' | 'unauthenticated' | 'error';

const statusMeta: Record<CourseStatus, { label: string; className: string }> = {
  not_started: { label: '未开始', className: 'liquid-badge liquid-badge-neutral' },
  learning: { label: '学习中', className: 'liquid-badge liquid-badge-info' },
  completed: { label: '已完成', className: 'liquid-badge liquid-badge-success' },
};

const regenerationMeta = { label: '需要重新生成', className: 'liquid-badge liquid-badge-warning' };

function getModeLabel(mode?: string | null) {
  if (mode === 'lite') return '快速规划';
  if (mode === 'deep') return '深度 AILINES AI 规划';
  if (mode === 'image') return '生图模式';
  return '';
}

function normalizePercent(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function formatDateTime(value?: string | null) {
  if (!value) return '暂无记录';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '暂无记录';

  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function LoadingState() {
  return (
    <div className="space-y-4">
      <AilinesGeneratingState
        type="restore"
        title="正在加载我的课堂"
        subtitle="AILINES AI 正在读取课程列表、学习进度和继续学习入口。"
        steps={["正在读取课程记录", "正在恢复课程进度", "正在准备继续学习入口", "正在整理课堂列表"]}
        compact
        showSkeleton={false}
        estimatedSeconds={6}
      />
      <section className="stagger-fade grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="liquid-surface liquid-surface-card liquid-edge-highlight min-w-0 p-4 sm:p-6">
          <div className="liquid-skeleton h-4 w-24" />
          <div className="liquid-skeleton mt-4 h-7 w-3/4" />
          <div className="liquid-skeleton mt-3 h-4 w-full" />
          <div className="liquid-skeleton mt-6 h-2.5 w-full" />
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <div className="liquid-skeleton h-11" />
            <div className="liquid-skeleton h-11" />
          </div>
        </div>
        ))}
      </section>
    </div>
  );
}

export function MyCoursesClient() {
  const [state, setState] = useState<LoadState>('loading');
  const [courses, setCourses] = useState<MyCourseItem[]>([]);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadCourses = useCallback(async () => {
    setState('loading');
    setError('');

    try {
      const response = await fetch('/api/my-courses', { cache: 'no-store' });
      if (response.status === 401) {
        setCourses([]);
        setState('unauthenticated');
        return;
      }

      if (!response.ok) throw new Error('load failed');
      const data = await response.json() as { courses?: MyCourseItem[] };
      setCourses(Array.isArray(data.courses) ? data.courses : []);
      setState('ready');
    } catch (loadError) {
      log.warn('Load my courses failed', loadError instanceof Error ? loadError.message : 'unknown');
      setError('课程加载失败，请刷新后重试。');
      setState('error');
    }
  }, []);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  const stats = useMemo(() => {
    const total = courses.length;
    const learning = courses.filter((course) => course.status === 'learning').length;
    const completed = courses.filter((course) => course.status === 'completed').length;
    const average = total > 0 ? normalizePercent(courses.reduce((sum, course) => sum + normalizePercent(course.progressPercent), 0) / total) : 0;
    return { total, learning, completed, average };
  }, [courses]);

  // 纯展示派生：只用于「继续学习」区块挑选最近的一门课，不改变任何数据/请求逻辑。
  const continueCourse = courses.find((course) => course.status !== 'completed') || courses[0] || null;

  async function handleDelete(course: MyCourseItem) {
    const confirmed = window.confirm('确定要删除这门课程吗？删除后该课程的学习记录也会被删除，无法恢复。');
    if (!confirmed) return;

    setDeletingId(course.id);
    setError('');
    try {
      const response = await fetch(`/api/my-courses/${encodeURIComponent(course.id)}`, { method: 'DELETE' });
      if (!response.ok) {
        const data = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(data?.error || '课程删除失败，请稍后重试。');
      }
      setCourses((current) => current.filter((item) => item.id !== course.id));
      window.dispatchEvent(new Event('ailines-course-history-updated'));
    } catch (deleteError) {
      log.warn('Delete course failed', deleteError instanceof Error ? deleteError.message : 'unknown');
      setError(deleteError instanceof Error ? deleteError.message : '课程删除失败，请稍后重试。');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <section className="liquid-surface-strong liquid-edge-highlight overflow-hidden p-6 animate-fade-in sm:p-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--ailines-cyan)]"><GraduationCap className="h-4 w-4" />课程中心</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--ailines-text)] sm:text-4xl lg:text-5xl">我的课堂</h1>
            <p className="mt-4 max-w-3xl break-words text-base leading-8 text-[var(--ailines-muted)] sm:text-lg">继续你的 AILINES AI 学习旅程，集中管理课程、进度和下一步学习入口。</p>
          </div>
          <Link href="/" className="liquid-button inline-flex min-h-11 items-center justify-center gap-2 px-5 text-sm">
            <Plus className="h-4 w-4" />
            创建新课程
          </Link>
        </div>
      </section>

      {state === 'unauthenticated' ? (
        <section className="liquid-surface liquid-edge-highlight p-8 text-center">
          <LogIn className="mx-auto h-12 w-12 text-amber-200" />
          <h2 className="mt-4 text-2xl font-semibold tracking-tight text-[var(--ailines-text)]">请先登录后查看我的课堂</h2>
          <p className="mt-3 text-sm leading-6 text-[var(--ailines-muted)]">登录后才能查看与你账号关联的课程和学习记录，避免看到其他人的课程。</p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Link href="/login" className="liquid-button inline-flex min-h-11 items-center justify-center gap-2 px-5 text-sm">
              <LogIn className="h-4 w-4" />登录
            </Link>
            <Link href="/register" className="liquid-button-secondary inline-flex min-h-11 items-center justify-center gap-2 px-5 text-sm">
              <UserPlus className="h-4 w-4" />注册
            </Link>
          </div>
        </section>
      ) : null}

      {state === 'error' ? (
        <section className="liquid-surface liquid-edge-highlight p-8 text-center">
          <AlertCircle className="mx-auto h-12 w-12 text-red-200" />
          <h2 className="mt-4 text-2xl font-semibold tracking-tight text-[var(--ailines-text)]">课程加载失败，请刷新后重试。</h2>
          <p className="mt-3 text-sm leading-6 text-[var(--ailines-muted)]">{error || '暂时无法读取我的课堂。'}</p>
          <button type="button" onClick={loadCourses} className="liquid-button mt-6 inline-flex min-h-11 items-center justify-center gap-2 px-5 text-sm">
            <RefreshCw className="h-4 w-4" />重试
          </button>
        </section>
      ) : null}

      {state === 'loading' ? <LoadingState /> : null}

      {state === 'ready' && courses.length === 0 ? (
        <section className="animate-soft-pop">
          <LiquidEmptyState
            icon={<Sparkles className="h-5 w-5" />}
            title="你还没有创建课程"
            description="从一个学习目标开始，让 AILINES AI 为你生成课程化学习路线。"
            action={<Link href="/" className="liquid-button inline-flex min-h-11 px-5 text-sm">创建第一门课程</Link>}
          />
        </section>
      ) : null}

      {state === 'ready' && courses.length > 0 ? (
        <>
          <section className="stagger-fade grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="liquid-surface-soft liquid-surface-card liquid-edge-highlight min-w-0 p-5">
              <p className="text-sm font-semibold text-[var(--ailines-muted)]">总课程数</p>
              <p className="mt-2 text-3xl font-semibold text-[var(--ailines-text)]">{stats.total}</p>
            </div>
            <div className="liquid-surface-soft liquid-surface-card liquid-edge-highlight min-w-0 p-5">
              <p className="text-sm font-semibold text-[var(--ailines-muted)]">学习中</p>
              <p className="mt-2 text-3xl font-semibold text-[var(--ailines-cyan)]">{stats.learning}</p>
            </div>
            <div className="liquid-surface-soft liquid-surface-card liquid-edge-highlight min-w-0 p-5">
              <p className="text-sm font-semibold text-[var(--ailines-muted)]">已完成</p>
              <p className="mt-2 text-3xl font-semibold text-emerald-200">{stats.completed}</p>
            </div>
            <div className="liquid-surface-soft liquid-surface-card liquid-edge-highlight min-w-0 p-5">
              <p className="text-sm font-semibold text-[var(--ailines-muted)]">平均进度</p>
              <p className="mt-2 text-3xl font-semibold text-[var(--ailines-text)]">{stats.average}%</p>
            </div>
          </section>

          {continueCourse ? (
            <section className="liquid-surface liquid-surface-card liquid-edge-highlight min-w-0 p-5 sm:p-6">
              <div className="grid gap-5 lg:grid-cols-[1fr_auto] lg:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--ailines-cyan)]">
                      <PlayCircle className="h-4 w-4" />继续学习
                    </p>
                    <span className={`inline-flex ${continueCourse.needsRegeneration ? regenerationMeta.className : (statusMeta[continueCourse.status] || statusMeta.not_started).className}`}>
                      {continueCourse.needsRegeneration ? regenerationMeta.label : (statusMeta[continueCourse.status] || statusMeta.not_started).label}
                    </span>
                  </div>
                  <h2 className="mt-3 break-words text-xl font-semibold tracking-tight text-[var(--ailines-text)] sm:text-2xl">{continueCourse.title || continueCourse.goal}</h2>
                  <p className="mt-2 break-words text-sm leading-6 text-[var(--ailines-muted)]">
                    最近学习：{continueCourse.lastLearningLabel || '暂无学习位置'} · {formatDateTime(continueCourse.lastStudiedAt || continueCourse.updatedAt)}
                  </p>
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-sm font-semibold text-[var(--ailines-text)]">
                      <span>学习进度</span>
                      <span className="text-[var(--ailines-cyan)]">{normalizePercent(continueCourse.progressPercent)}%</span>
                    </div>
                    <div className="liquid-progress mt-2">
                      <div className="liquid-progress-fill soft-progress-fill" style={{ width: `${normalizePercent(continueCourse.progressPercent)}%` }} />
                    </div>
                  </div>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
                  <Link
                    href={continueCourse.needsRegeneration ? `/?goal=${encodeURIComponent(continueCourse.goal)}&mode=${continueCourse.mode === 'lite' ? 'lite' : 'deep'}` : (continueCourse.continueUrl || continueCourse.planUrl)}
                    className="liquid-button inline-flex min-h-11 items-center justify-center gap-2 px-5 text-sm"
                  >
                    <PlayCircle className="h-4 w-4" />
                    {continueCourse.needsRegeneration ? '重新生成课程' : continueCourse.status === 'completed' ? '复习课程' : continueCourse.status === 'not_started' ? '开始学习' : '继续学习'}
                  </Link>
                  <Link href={continueCourse.planUrl} className="liquid-button-secondary inline-flex min-h-11 items-center justify-center gap-2 px-5 text-sm">
                    <BookOpen className="h-4 w-4" />查看课程
                  </Link>
                </div>
              </div>
            </section>
          ) : null}

          {error ? <div className="liquid-alert-danger text-sm font-semibold">{error}</div> : null}

          <section className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-[var(--ailines-text)]">全部课程</h2>
              <span className="liquid-chip inline-flex">{stats.total} 门课程</span>
            </div>
            <div className="stagger-fade grid gap-4 lg:grid-cols-2">
              {courses.map((course) => {
                const percent = normalizePercent(course.progressPercent);
                const meta = course.needsRegeneration ? regenerationMeta : statusMeta[course.status] || statusMeta.not_started;
                const modeLabel = getModeLabel(course.mode);
                const primaryLabel = course.needsRegeneration ? '重新生成课程' : course.status === 'completed' ? '复习课程' : course.status === 'not_started' ? '开始学习' : '继续学习';
                const primaryHref = course.needsRegeneration ? `/?goal=${encodeURIComponent(course.goal)}&mode=${course.mode === 'lite' ? 'lite' : 'deep'}` : (course.continueUrl || course.planUrl);
                return (
                  <article key={course.id} className="liquid-surface liquid-surface-card liquid-edge-highlight interactive-card min-w-0 p-4 sm:p-6">
                    <div className="flex min-w-0 items-start justify-between gap-3 sm:gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {modeLabel ? <span className="liquid-chip inline-flex">{modeLabel}</span> : null}
                          <span className={`inline-flex ${meta.className}`}>{meta.label}</span>
                        </div>
                        <h3 className="mt-3 line-clamp-3 break-words text-xl font-semibold tracking-tight text-[var(--ailines-text)] sm:text-2xl">{course.title || course.goal}</h3>
                        <p className="mt-3 line-clamp-3 break-words text-sm leading-6 text-[var(--ailines-muted)]">{course.summary || course.goal}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(course)}
                        disabled={deletingId === course.id}
                        className="interactive-button inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--ailines-radius-sm)] border border-white/12 bg-white/5 text-[var(--ailines-muted)] transition hover:border-red-400/40 hover:bg-red-500/15 hover:text-red-200 disabled:cursor-not-allowed"
                        aria-label="删除课程"
                      >
                        {deletingId === course.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                      </button>
                    </div>

                    <div className="mt-5 space-y-3">
                      <div>
                        <div className="flex items-center justify-between text-sm font-semibold text-[var(--ailines-text)]">
                          <span>学习进度</span>
                          <span className="text-[var(--ailines-cyan)]">{percent}%</span>
                        </div>
                        <div className="liquid-progress mt-2">
                          <div className="liquid-progress-fill soft-progress-fill" style={{ width: `${percent}%` }} />
                        </div>
                      </div>
                      <div className="grid min-w-0 gap-2 text-sm text-[var(--ailines-muted)] sm:grid-cols-2">
                        <p className="flex min-w-0 items-start gap-2 break-words"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-200" />完成卡片：{course.completedCards} / {course.totalCards}</p>
                        <p className="flex min-w-0 items-start gap-2 break-words"><Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ailines-cyan)]" />创建：{formatDateTime(course.createdAt)}</p>
                        <p className="break-words sm:col-span-2">最近学习：{course.lastLearningLabel || '暂无学习位置'} · {formatDateTime(course.lastStudiedAt || course.updatedAt)}</p>
                      </div>
                    </div>

                    {course.needsRegeneration ? (
                      <div className="liquid-alert-warn mt-5 text-sm leading-6">
                        <p className="font-semibold">课程内容未生成完整</p>
                        <p className="mt-1">这门课不会展示假内容。请重新生成后再继续学习。</p>
                      </div>
                    ) : null}

                    <div className="mt-6 grid gap-3 sm:grid-cols-2">
                      <Link href={primaryHref} className="liquid-button inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm">
                        <PlayCircle className="h-4 w-4" />{primaryLabel}
                      </Link>
                      <Link href={course.planUrl} className="liquid-button-secondary inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm">
                        <BookOpen className="h-4 w-4" />查看课程
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
