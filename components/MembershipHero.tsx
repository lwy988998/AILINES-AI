import { getMembershipLabel, type MembershipTier } from '@/lib/membership/tiers';

export function MembershipHero({ tier = 'free' }: { tier?: MembershipTier }) {
  const tierBadge = tier === 'free' ? 'liquid-badge-neutral' : 'liquid-badge-pro';

  return (
    <section className="liquid-surface liquid-edge-highlight p-6 sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--ailines-cyan)]">AILINES Membership</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[var(--ailines-text)] sm:text-4xl lg:text-5xl">会员方案</h1>
      <p className="mt-4 max-w-3xl text-base leading-8 text-[var(--ailines-muted)] sm:text-lg">
        Free / Pro / Max 三档方案适用于不同学习频率。当前如需开通 Pro 或 Max，请联系管理员。
      </p>
      <p className="liquid-surface-soft mt-5 px-4 py-3 text-sm font-medium leading-6 text-[var(--ailines-muted)]">
        当前方案：<span className={`liquid-badge inline-flex ${tierBadge}`}>{getMembershipLabel(tier)}</span>。登录后可同步权益；Pro / Max 可联系管理员开通。
      </p>
    </section>
  );
}
