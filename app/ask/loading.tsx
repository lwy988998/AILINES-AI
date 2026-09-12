import { SiteHeader } from '@/components/site-header';
import { LiquidPageLoading } from '@/components/ui/liquid-page-loading';

export default function AskLoading() {
  return (
    <main className="liquid-page mobile-app-page">
      <SiteHeader />
      <LiquidPageLoading label="正在准备问答工作区" rows={3} />
    </main>
  );
}
