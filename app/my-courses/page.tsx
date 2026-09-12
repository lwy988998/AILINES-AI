import { MyCoursesClient } from '@/components/course/MyCoursesClient';
import { SiteHeader } from '@/components/site-header';

export const dynamic = 'force-dynamic';

export default function MyCoursesPage() {
  return (
    <main className="liquid-page mobile-app-page">
      <SiteHeader />
      <MyCoursesClient />
    </main>
  );
}
