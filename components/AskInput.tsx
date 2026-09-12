import { Send } from 'lucide-react';

type AskInputProps = {
  goal: string;
  defaultQuestion?: string;
  mode?: 'lite' | 'deep';
};

export function AskInput({ goal, defaultQuestion = '', mode = 'deep' }: AskInputProps) {
  return (
    <section className="sticky bottom-0">
      <div className="liquid-surface-strong liquid-edge-highlight block p-4 sm:p-5">
        <form action="/ask" method="GET" className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <input type="hidden" name="goal" value={goal} />
          <input type="hidden" name="mode" value={mode} />
          <label htmlFor="ask-input" className="sr-only">
            输入你的问题
          </label>
          <textarea
            id="ask-input"
            name="question"
            required
            defaultValue={defaultQuestion}
            rows={3}
            placeholder="请输入你遇到的问题"
            className="liquid-textarea min-h-24 flex-1 text-base"
          />
          <button
            type="submit"
            className="liquid-button inline-flex min-h-12 items-center justify-center gap-2 px-5 text-sm"
          >
            <Send className="h-4 w-4" />
            发送
          </button>
        </form>
        <p className="mt-3 text-xs leading-5 text-[var(--ailines-muted)]">发送后会生成步骤化解答，方便你继续学习。</p>
      </div>
    </section>
  );
}
