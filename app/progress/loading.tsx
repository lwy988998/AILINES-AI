import { SiteHeader } from '@/components/site-header';
import { AilinesGeneratingState } from '@/components/ui/AilinesGeneratingState';

export default function ProgressLoading() {
  return (
    <main className="flex min-h-screen flex-col bg-[#f5f9ff]">
      <SiteHeader />
      <div className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-4 py-6 sm:px-6 lg:px-8">
        <AilinesGeneratingState type="progress" estimatedSeconds={8} />
      </div>
    </main>
  );
}
