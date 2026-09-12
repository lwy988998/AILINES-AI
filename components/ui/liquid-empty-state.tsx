import type { ReactNode } from 'react';

/**
 * 全站统一空状态：图标 + 标题 + 说明 + CTA。
 */
export function LiquidEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="liquid-empty-state">
      {icon ? (
        <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/5 text-[var(--ailines-cyan)]">
          {icon}
        </span>
      ) : null}
      <p className="mt-1 text-base font-semibold text-[var(--ailines-text)]">{title}</p>
      {description ? (
        <p className="max-w-md text-sm leading-6 text-[var(--ailines-muted)]">{description}</p>
      ) : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}
