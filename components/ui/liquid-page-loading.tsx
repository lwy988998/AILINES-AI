/**
 * 全站统一页面加载态。
 * 视觉：AILINES 文字标 + 青蓝脉冲点 + Liquid 骨架，替代各页面各自不同的 spinner。
 */
export function LiquidPageLoading({
  label = '正在加载',
  rows = 3,
}: {
  label?: string;
  rows?: number;
}) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col items-center px-4 py-14 sm:px-6">
      <div className="flex items-center gap-2.5">
        <span aria-hidden="true" className="liquid-pulse-dot" />
        <span className="text-sm font-semibold tracking-[0.18em] text-[var(--ailines-text)]">
          AILINES AI
        </span>
      </div>
      <p className="mt-3 text-sm text-[var(--ailines-muted)]">{label}</p>

      <div className="mt-8 w-full space-y-3" aria-hidden="true">
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className="liquid-skeleton h-4"
            style={{ width: `${[100, 86, 68, 92, 74][index % 5]}%` }}
          />
        ))}
        <div className="liquid-surface-soft liquid-skeleton h-28 w-full" />
      </div>
    </div>
  );
}
