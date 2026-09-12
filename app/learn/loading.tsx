import { SiteHeader } from '@/components/site-header';
import { LiquidPageLoading } from '@/components/ui/liquid-page-loading';

export default function LearnLoading() {
  return (
    <main className="liquid-page mobile-app-page">
      <SiteHeader />
      <LiquidPageLoading label="正在准备学习内容" rows={4} />
    </main>
  );
}
