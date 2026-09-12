import Link from 'next/link';
import { ArrowLeft, Home, ImageIcon } from 'lucide-react';
import { ImageGeneratorClient } from '@/components/image/ImageGeneratorClient';
import { SiteHeader } from '@/components/site-header';
import { LiquidEmptyState } from '@/components/ui/liquid-empty-state';

export const dynamic = 'force-dynamic';

type ImagePageProps = {
  searchParams: Promise<{
    prompt?: string;
    mode?: string;
    anonymousId?: string;
  }>;
};

function decodeValue(value: string | undefined) {
  return value?.trim() || '';
}

function createRegenerateHref(prompt: string, anonymousId?: string) {
  const params = new URLSearchParams({ prompt, mode: 'image', regenerate: String(Date.now()) });
  if (anonymousId) params.set('anonymousId', anonymousId);
  return `/image?${params.toString()}`;
}

export default async function ImagePage({ searchParams }: ImagePageProps) {
  const params = await searchParams;
  const prompt = decodeValue(params.prompt);
  const anonymousId = decodeValue(params.anonymousId);
  const regenerateHref = prompt ? createRegenerateHref(prompt, anonymousId) : '/';

  return (
    <main className="liquid-page mobile-app-page">
      <SiteHeader />
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 md:px-6 lg:px-8 lg:py-10 xl:max-w-7xl">
        <section className="liquid-surface liquid-edge-highlight p-6 sm:p-8">
          <div className="mobile-button-stack flex flex-wrap gap-3">
            <Link href="/" className="liquid-button-secondary inline-flex min-h-10 px-4 text-sm">
              <ArrowLeft className="h-4 w-4" />
              返回首页
            </Link>
            {prompt ? (
              <Link href={regenerateHref} className="liquid-button inline-flex min-h-10 px-4 text-sm">
                <ImageIcon className="h-4 w-4" />
                重新生成
              </Link>
            ) : null}
          </div>

          <div className="mt-8">
            <div className="liquid-badge liquid-badge-info mb-4 inline-flex">
              <ImageIcon className="h-3.5 w-3.5" />
              AILINES AI 图片生成
            </div>
            <h1 className="break-words text-2xl font-bold tracking-tight text-[var(--ailines-text)] sm:text-4xl lg:text-5xl">
              AILINES AI 图片生成
            </h1>
            <p className="mt-3 max-w-3xl break-words text-sm leading-7 text-[var(--ailines-muted)] sm:mt-4 sm:text-lg sm:leading-8">
              AILINES AI 会根据你的描述生成图片。描述越具体，画面越接近你的预期。
            </p>
          </div>
        </section>

        {prompt ? (
          <ImageGeneratorClient initialPrompt={prompt} anonymousId={anonymousId} />
        ) : (
          <LiquidEmptyState
            icon={<ImageIcon className="h-5 w-5" />}
            title="请输入图片需求"
            description="回到首页选择“生图模式”，描述你想生成的图片，例如：未来感 AI 学习助手海报。"
            action={
              <Link href="/" className="liquid-button inline-flex min-h-11 px-5 text-sm">
                <Home className="h-4 w-4" />
                返回首页
              </Link>
            }
          />
        )}
      </div>
    </main>
  );
}
