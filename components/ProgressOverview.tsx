type ProgressOverviewProps = {
  completedCount: number;
  totalCount: number;
  percent: number;
  onReset: () => void;
  syncLabel?: string;
};

function getStatusText(percent: number) {
  if (percent === 0) return '准备开始';
  if (percent < 50) return '学习中';
  if (percent < 100) return '进展不错';
  return '已完成';
}

export function ProgressOverview({ completedCount, totalCount, percent, onReset, syncLabel }: ProgressOverviewProps) {
  return (
    <section className="liquid-surface liquid-edge-highlight p-6 sm:p-8">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[var(--ailines-cyan)]">进度总览</p>
          <div className="mt-3 flex flex-wrap items-end gap-x-4 gap-y-2">
            <p className="text-5xl font-semibold tracking-tight text-[var(--ailines-text)]">{percent}%</p>
            <p className="pb-1 text-base font-medium text-[var(--ailines-muted)]">
              {completedCount} / {totalCount} 个任务已完成
            </p>
          </div>
          <p className="mt-3 text-lg font-semibold text-[var(--ailines-text)]">{getStatusText(percent)}</p>
          {syncLabel ? <p className="mt-2 text-sm font-medium text-[var(--ailines-muted)]">{syncLabel}</p> : null}
        </div>
        <button
          type="button"
          onClick={onReset}
          className="liquid-button-danger inline-flex min-h-11 items-center justify-center px-5 text-sm"
        >
          重置进度
        </button>
      </div>
      <div className="liquid-progress mt-6">
        <div
          className="liquid-progress-fill soft-progress-fill"
          style={{ width: `${percent}%` }}
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="整体学习进度"
        />
      </div>
    </section>
  );
}
