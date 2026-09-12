import Link from 'next/link';
import { exampleQuestions } from '@/lib/mockAnswers';

type QuestionExamplesProps = {
  goal: string;
};

export function QuestionExamples({ goal }: QuestionExamplesProps) {
  return (
    <section className="liquid-surface liquid-edge-highlight block p-5 sm:p-6">
      <div className="mb-4">
        <p className="text-sm font-semibold text-[var(--ailines-cyan)]">示例问题</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-[var(--ailines-text)]">不知道怎么问？可以先点一个</h2>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {exampleQuestions.map((question) => (
          <Link
            key={question}
            href={`/ask?goal=${encodeURIComponent(goal)}&question=${encodeURIComponent(question)}`}
            className="liquid-surface-soft interactive-card block px-4 py-3 text-left text-sm font-semibold leading-6 text-[var(--ailines-text)]"
          >
            {question}
          </Link>
        ))}
      </div>
    </section>
  );
}
