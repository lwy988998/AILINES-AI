import { SiteHeader } from '@/components/site-header';
import { LiquidPageLoading } from '@/components/ui/liquid-page-loading';

export default function PhaseLoading() {
  return (
    <main className="liquid-page mobile-app-page">
      <SiteHeader />
      <LiquidPageLoading label="正在载入阶段任务" rows={3} />
    </main>
  );
}
