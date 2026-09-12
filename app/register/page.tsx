import Image from 'next/image';
import { RegisterForm } from '@/components/auth/RegisterForm';
import { SiteHeader } from '@/components/site-header';

export default function RegisterPage() {
  return (
    <main className="liquid-page">
      <SiteHeader />
      <section className="relative mx-auto flex w-full max-w-md flex-col items-center px-4 pb-16 pt-10 sm:px-6 md:pt-14">
        <div className="relative inline-flex items-center justify-center">
          {/* 柔和冰蓝光池：深蓝 Logo 在深空背景上清晰可读（Logo 像素不动） */}
          <span aria-hidden="true" className="liquid-bloom" />
          <Image
            src="/ailines-logo-transparent.png"
            alt="AILINES AI"
            width={1024}
            height={776}
            priority
            className="liquid-logo relative z-10 h-24 w-auto max-w-full object-contain md:h-28"
          />
        </div>

        <div className="relative mt-6 w-full">
          {/* 青紫折射光源：让玻璃卡片有东西可以折射 */}
          <span aria-hidden="true" className="liquid-bloom-accent" />
          <RegisterForm />
        </div>
      </section>
    </main>
  );
}
