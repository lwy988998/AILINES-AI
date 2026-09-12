import { SiteHeader } from '@/components/site-header';
import { LiquidPageLoading } from '@/components/ui/liquid-page-loading';

export default function PlanLoading() {
  return (
    <main className="liquid-page mobile-app-page">
      <SiteHeader />
      <LiquidPageLoading label="正在生成课程路线" rows={3} />
    </main>
  );
}
