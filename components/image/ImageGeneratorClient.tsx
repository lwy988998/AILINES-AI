'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Download, ImageIcon, RefreshCw } from 'lucide-react';
import { getOrCreateAnonymousId } from '@/lib/anonymousId';
import { AilinesGeneratingState } from '@/components/ui/AilinesGeneratingState';

type ImageGenerationState = {
  status: 'idle' | 'loading' | 'success' | 'error';
  imageUrl?: string;
  imageBase64?: string;
  mimeType?: string;
  revisedPrompt?: string;
  message?: string;
};

type ImageGeneratorClientProps = {
  initialPrompt: string;
  anonymousId?: string;
};

function buildDataUrl(imageBase64?: string, mimeType = 'image/png') {
  if (!imageBase64) return '';
  return imageBase64.startsWith('data:') ? imageBase64 : `data:${mimeType};base64,${imageBase64}`;
}

export function ImageGeneratorClient({ initialPrompt, anonymousId }: ImageGeneratorClientProps) {
  const [state, setState] = useState<ImageGenerationState>({ status: 'loading' });
  const requestIdRef = useRef(0);
  const prompt = initialPrompt.trim();
  const imageSrc = useMemo(() => state.imageUrl || buildDataUrl(state.imageBase64, state.mimeType), [state.imageBase64, state.imageUrl, state.mimeType]);

  async function generate() {
    if (!prompt) {
      setState({ status: 'error', message: '请输入图片需求。' });
      return;
    }

    const requestId = Date.now();
    requestIdRef.current = requestId;
    setState({ status: 'loading' });

    try {
      const response = await fetch('/api/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, size: '1024x1024', anonymousId: anonymousId || getOrCreateAnonymousId() }),
      });
      const result = await response.json() as {
        success?: boolean;
        imageUrl?: string;
        imageBase64?: string;
        mimeType?: string;
        revisedPrompt?: string;
        message?: string;
      };

      if (requestIdRef.current !== requestId) return;

      if (response.ok && result.success && (result.imageUrl || result.imageBase64)) {
        setState({
          status: 'success',
          imageUrl: result.imageUrl,
          imageBase64: result.imageBase64,
          mimeType: result.mimeType || 'image/png',
          revisedPrompt: result.revisedPrompt,
        });
        return;
      }

      setState({ status: 'error', message: '图片生成未完成。你可以稍后重试，或调整描述后再次生成。' });
    } catch {
      if (requestIdRef.current === requestId) {
        setState({ status: 'error', message: '图片生成未完成。你可以稍后重试，或调整描述后再次生成。' });
      }
    }
  }

  useEffect(() => {
    generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt]);

  return (
    <section className="liquid-surface liquid-edge-highlight block min-w-0 p-4 sm:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[var(--ailines-cyan)]">生成需求</p>
          <h1 className="mt-2 break-words text-2xl font-semibold tracking-tight text-[var(--ailines-text)] sm:text-3xl">{prompt}</h1>
          <p className="mt-3 max-w-3xl break-words text-sm leading-6 text-[var(--ailines-muted)]">AILINES AI 会根据你的描述生成图片。你可以调整描述重新生成，也可以在结果完成后保存图片。</p>
        </div>
        <button
          type="button"
          onClick={generate}
          disabled={state.status === 'loading'}
          className="liquid-button inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm"
        >
          <RefreshCw className={`h-4 w-4 ${state.status === 'loading' ? 'motion-safe:animate-pulse' : ''}`} />
          {state.status === 'loading' ? '生成中' : '重新生成'}
        </button>
      </div>

      <div className="mt-6 max-w-full">
        {state.status === 'loading' ? (
          <div className="liquid-surface-soft block max-w-full p-3 sm:p-5">
            <div className="rounded-[var(--ailines-radius-md)] border border-dashed border-white/15 p-2 sm:p-4">
              <AilinesGeneratingState type="image" />
            </div>
          </div>
        ) : null}

        {state.status === 'success' && imageSrc ? (
          <div className="liquid-surface animate-fade-in block space-y-4 p-4 sm:p-6">
            <div className="flex justify-center rounded-[var(--ailines-radius-lg)] border border-white/10 bg-[rgba(4,8,20,0.55)] p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageSrc} alt={prompt} className="max-h-[720px] w-auto max-w-full rounded-[var(--ailines-radius-md)] object-contain" />
            </div>
            <div className="flex min-w-0 flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 break-words text-sm leading-6 text-[var(--ailines-muted)]">
                {state.revisedPrompt ? <p>优化描述：{state.revisedPrompt}</p> : null}
              </div>
              <a
                href={imageSrc}
                download="ailines-ai-image.png"
                target="_blank"
                rel="noreferrer"
                className="liquid-button-secondary inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm"
              >
                <Download className="h-4 w-4" />
                下载图片
              </a>
            </div>
          </div>
        ) : null}

        {state.status === 'error' ? (
          <div className="liquid-surface-soft flex min-h-[320px] flex-col items-center justify-center gap-4 p-4 text-center animate-soft-pop sm:min-h-[420px] sm:p-8">
            <div className="inline-flex h-14 w-14 items-center justify-center rounded-[var(--ailines-radius-md)] border border-amber-200/30 bg-amber-400/10 text-amber-200">
              <ImageIcon className="h-7 w-7" />
            </div>
            <div>
              <p className="text-lg font-semibold text-[var(--ailines-text)]">{state.message || '图片生成未完成。你可以稍后重试，或调整描述后再次生成。'}</p>
              <p className="mt-2 text-sm leading-6 text-[var(--ailines-muted)]">请检查描述是否清晰，或稍后再试。</p>
            </div>
            <div className="flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row sm:flex-wrap">
              <button
                type="button"
                onClick={generate}
                className="liquid-button inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm"
              >
                <RefreshCw className="h-4 w-4" />
                重新生成
              </button>
              <Link href="/" className="liquid-button-secondary inline-flex min-h-11 items-center justify-center px-4 text-sm">
                修改描述
              </Link>
              <Link href="/" className="liquid-button-secondary inline-flex min-h-11 items-center justify-center px-4 text-sm">
                返回首页
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
