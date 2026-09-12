const benefitRows = [
  ['每日课程生成', '3 次', '30 次', '200 次'],
  ['每日学习卡片生成', '3 次', '50 次', '300 次'],
  ['每日生图', '1 次', '20 次', '100 次'],
  ['历史课堂', '支持', '支持', '支持'],
  ['课程进度保存', '支持', '支持', '支持'],
  ['深度 AILINES AI 规划', 'Pro 提示', '支持', '支持'],
  ['课程课件和思维导图', '升级提示', '支持', '支持'],
  ['浮动 AILINES AI 助手', '升级提示', '支持', '支持'],
];

export function BenefitsTable() {
  return (
    <section className="liquid-surface min-w-0 overflow-hidden p-4 sm:p-6 lg:p-8">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--ailines-cyan)]">权益对比</p>
        <h2 className="mt-2 break-words text-2xl font-semibold tracking-tight text-[var(--ailines-text)]">Free / Pro / Max 权限与额度</h2>
      </div>
      <div className="max-w-full overflow-x-auto">
        <table className="liquid-table min-w-[680px]">
          <thead>
            <tr>
              {['权益', 'Free', 'Pro', 'Max'].map((header) => (
                <th key={header}>{header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {benefitRows.map((row) => (
              <tr key={row[0]}>
                {row.map((cell, index) => (
                  <td
                    key={`${row[0]}-${index}-${cell}`}
                    className={index === 0 ? 'font-semibold text-[var(--ailines-text)]' : 'text-[var(--ailines-muted)]'}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
