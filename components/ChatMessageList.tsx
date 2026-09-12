'use client';

import { Copy, MessageCircleQuestion } from 'lucide-react';
import type { ChatMessage } from '@/lib/mockAnswers';
import { LiquidEmptyState } from '@/components/ui/liquid-empty-state';

type ChatMessageListProps = {
  messages: ChatMessage[];
};

export function ChatMessageList({ messages }: ChatMessageListProps) {
  async function copyCommand(command: string) {
    try {
      await navigator.clipboard.writeText(command);
      alert('已复制');
    } catch {
      alert('复制失败，请手动复制');
    }
  }

  if (messages.length === 0) {
    return (
      <LiquidEmptyState
        icon={<MessageCircleQuestion className="h-5 w-5" />}
        title="还没有问题"
        description="你可以点击示例问题，或在下方输入学习中遇到的具体问题。"
      />
    );
  }

  return (
    <section className="liquid-surface liquid-edge-highlight block space-y-4 p-4 sm:p-6">
      {messages.map((message) => {
        const isUser = message.role === 'user';

        return (
          <article key={message.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
            {isUser ? (
              <div className="min-w-0 max-w-[92%] rounded-[var(--ailines-radius-lg)] border border-white/15 bg-[rgba(56,189,248,0.16)] px-5 py-4 text-sm leading-6 text-[var(--ailines-text)] sm:max-w-[78%]">
                <p className="whitespace-pre-wrap break-words">{message.content}</p>
              </div>
            ) : (
              <div className="liquid-panel block min-w-0 max-w-[92%] p-4 sm:max-w-[78%] sm:p-5">
                <div className="liquid-prose">
                  {message.pending ? <p className="text-[var(--ailines-muted)]">AILINES AI 正在思考...</p> : null}
                  {message.error ? <p className="text-amber-200">{message.error}</p> : null}
                  {message.answer?.title ? <h3>{message.answer.title}</h3> : null}
                  {message.answer?.steps.length ? (
                    <ol>
                      {message.answer.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  ) : null}
                  {message.answer?.tips.length ? (
                    <div className="liquid-surface-soft block p-4">
                      <span className="block text-xs font-semibold text-[var(--ailines-cyan)]">提示</span>
                      <ul>
                        {message.answer.tips.map((tip) => (
                          <li key={tip}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {message.answer?.commands.map((command) => (
                    <div key={command}>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-semibold text-[var(--ailines-muted)]">可复制命令</span>
                        <button
                          type="button"
                          onClick={() => copyCommand(command)}
                          className="liquid-button-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          复制
                        </button>
                      </div>
                      <pre><code>{command}</code></pre>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}
