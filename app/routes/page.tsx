import { RoutesClient } from '@/components/RoutesClient';
import { SiteHeader } from '@/components/site-header';

export default function RoutesPage() {
  return (
    <main className="liquid-page mobile-app-page">
      <SiteHeader />
      <RoutesClient />
    </main>
  );
}
