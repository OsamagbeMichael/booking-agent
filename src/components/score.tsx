import score from '@/lib/score.json'

type Row = { name: string; agent: boolean; rules: boolean }

/** Only numbers we measured, with who wrote the test beside them. */
export function Score() {
  const rows = score.rows as Row[]
  if (!rows.length) return null
  const right = (who: 'agent' | 'rules') => rows.filter((r) => r[who]).length
  return (
    <section className="mt-16">
      <h2 className="text-3xl font-bold">Tested on {rows.length} awkward days</h2>
      <p className="mt-2 max-w-[68ch] text-pretty">The agent got {right('agent')} of {rows.length} right. Fixed rules with the same tools got {right('rules')}. A day is right when the final calendar and the way it got there are both correct. The days were written by an AI, not taken from a real salon, so real clients will be harder. Measured {score.date} with {score.model}.</p>
      <details className="mt-4">
        <summary className="min-h-11 cursor-pointer font-semibold underline underline-offset-4">See every day tested</summary>
        <table className="mt-3 w-full max-w-3xl text-left">
          <thead><tr className="border-b border-ink/40"><th className="py-2 pr-4">What happens</th><th className="pr-4">Agent</th><th>Rules</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.name} className="border-b border-ink/15"><td className="py-2 pr-4">{r.name}</td><td className={`pr-4 ${r.agent ? '' : 'font-bold text-cut'}`}>{r.agent ? 'Right' : 'Wrong'}</td><td className={r.rules ? '' : 'text-cut'}>{r.rules ? 'Right' : 'Wrong'}</td></tr>)}</tbody>
        </table>
      </details>
    </section>
  )
}
