import Link from 'next/link';
import { LockKeyhole, Sparkles } from 'lucide-react';
import type { MembershipFeature } from '@/lib/membership/permissions';
import { getUpgradeMessage } from '@/lib/membership/permissions';
import { getMembershipLabel, type MembershipTier } from '@/lib/membership/tiers';

type UpgradeRequiredCardProps = {
  feature: MembershipFeature;
  title?: string;
  description?: string;
  requiredTier?: MembershipTier;
  goal?: string;
  showLiteLink?: boolean;
  compact?: boolean;
};

export function UpgradeRequiredCard({ feature, title = '需要升级会员', description, requiredTier = 'pro', goal, showLiteLink = false, compact = false }: UpgradeRequiredCardProps) {
  const message = description || getUpgradeMessage(feature, requiredTier);
  const liteHref = `/plan?${new URLSearchParams({ goal: goal || '你的目标', mode: 'lite' }).toString()}`;

  return (
    <section className={`liquid-surface min-w-0 ${compact ? 'p-5' : 'p-6 sm:p-8'}`}>
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-amber-200">
            <LockKeyhole className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-200">{getMembershipLabel(requiredTier)} 功能</p>
            <h2 className={`mt-2 ${compact ? 'text-xl' : 'text-2xl'} font-semibold tracking-tight text-[var(--ailines-text)]`}>{title}</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--ailines-muted)]">{message}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-3 sm:flex-row md:flex-col lg:flex-row">
          <Link href="/membership" className="liquid-button inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm">
            <Sparkles className="h-4 w-4" />
            查看会员方案
          </Link>
          {showLiteLink ? (
            <Link href={liteHref} className="liquid-button-secondary inline-flex min-h-11 items-center justify-center px-4 text-sm">
              改用快速规划
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export function LockedFeatureCard({ feature, title, requiredTier = 'pro' }: { feature: MembershipFeature; title: string; requiredTier?: MembershipTier }) {
  return <UpgradeRequiredCard feature={feature} title={title} requiredTier={requiredTier} compact />;
}
