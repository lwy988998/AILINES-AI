'use client';

/**
 * 根级错误兜底。
 * 注意：global-error 会替换整个 root layout，因此 globals.css 不会生效，
 * 这里必须使用内联样式，保证即使根布局崩溃也仍然是 AILINES 品牌外观（而不是白屏裸 HTML）。
 * 同样不暴露 stack / 原始错误信息。
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="zh-CN">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.5rem',
          background:
            'radial-gradient(48rem 34rem at 10% -10%, rgba(37,99,235,0.34), transparent 62%), radial-gradient(44rem 32rem at 92% 0%, rgba(34,211,238,0.18), transparent 64%), linear-gradient(180deg, #070d1f 0%, #050a18 55%, #04070f 100%)',
          color: '#eaf2ff',
          fontFamily:
            'ui-sans-serif, system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '30rem',
            border: '1px solid rgba(255,255,255,0.16)',
            borderRadius: '1.75rem',
            background: 'rgba(9,16,36,0.92)',
            boxShadow: '0 34px 90px -40px rgba(2,6,23,0.95)',
            padding: '2rem',
            textAlign: 'center',
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: '0.8rem',
              fontWeight: 600,
              letterSpacing: '0.18em',
              color: '#22d3ee',
            }}
          >
            AILINES AI
          </p>
          <h1 style={{ margin: '0.85rem 0 0', fontSize: '1.5rem', fontWeight: 700 }}>
            应用暂时无法启动
          </h1>
          <p style={{ margin: '0.75rem 0 0', fontSize: '0.9rem', lineHeight: 1.7, color: '#a8bcd8' }}>
            你的学习数据是安全的。请重试，或重新打开 AILINES。
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: '1.5rem',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: '2.75rem',
              padding: '0 1.25rem',
              border: '1px solid rgba(255,255,255,0.2)',
              borderRadius: '0.875rem',
              background: 'linear-gradient(180deg, rgba(56,189,248,0.95), rgba(37,99,235,0.95))',
              color: '#ffffff',
              fontSize: '0.9rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            重试
          </button>
          {error.digest ? (
            <p style={{ margin: '1.25rem 0 0', fontSize: '0.7rem', color: '#a8bcd8', opacity: 0.7 }}>
              错误编号：{error.digest}
            </p>
          ) : null}
        </div>
      </body>
    </html>
  );
}
