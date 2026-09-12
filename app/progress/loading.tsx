import { SiteHeader } from '@/components/site-header';
import { LiquidPageLoading } from '@/components/ui/liquid-page-loading';

export default function ProgressLoading() {
  return (
    <main className="liquid-page mobile-app-page">
      <SiteHeader />
      <LiquidPageLoading label="正在汇总学习进度" rows={3} />
    </main>
  );
}
