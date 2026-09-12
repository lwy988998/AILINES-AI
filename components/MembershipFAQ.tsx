const faqs = [
  {
    question: '会员可以生成多少门课程？',
    answer: '不同方案拥有不同的每日课程生成额度。你可以在权益对比中查看当前可用次数。',
  },
  {
    question: 'Pro 和 Max 适合谁？',
    answer: 'Pro 适合持续学习和多课程管理；Max 适合高频学习、更多生图和更高额度需求。',
  },
  {
    question: '如何开通 Pro 或 Max？',
    answer: '请联系管理员开通。开通后登录账号即可同步对应权益。',
  },
  {
    question: '免费用户可以使用问答吗？',
    answer: '可以。Free 方案可使用课程生成、资料搜索和学习问答额度。',
  },
];

export function MembershipFAQ() {
  return (
    <section className="liquid-surface p-5 sm:p-6 lg:p-8">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--ailines-cyan)]">FAQ</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--ailines-text)]">常见问题</h2>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {faqs.map((faq) => (
          <article key={faq.question} className="liquid-surface-soft p-4 sm:p-5">
            <h3 className="text-base font-semibold text-[var(--ailines-text)]">{faq.question}</h3>
            <p className="mt-3 text-sm leading-6 text-[var(--ailines-muted)]">{faq.answer}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
