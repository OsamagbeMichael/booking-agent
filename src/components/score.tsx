import score from '@/lib/score.json'

type Row = { name: string; agent: boolean; rules: boolean }

/** Each awkward day is one strand of hair. A day done wrong is a strand cut short. */
function Strands({ rows, who, colour }: { rows: Row[]; who: 'agent' | 'rules'; colour: string }) {
  return (
    <svg aria-hidden viewBox="0 0 360 150" className="mt-4 block w-full" fill="none" stroke={colour} strokeWidth={13} strokeLinecap="round">
      {rows.map((r, i) => <path key={r.name} d={r[who] ? `M${10 + i * 20} 8q-9 34 0 67t0 67` : `M${10 + i * 20} 8q-7 18-2 38`} />)}
    </svg>
  )
}

/** Only numbers we measured, with who wrote the test beside them. */
export function Score() {
  const rows = score.rows as Row[]
  if (!rows.length) return null
  const right = (who: 'agent' | 'rules') => rows.filter((r) => r[who]).length
  return (
    <section className="wrap py-16 sm:py-24">
      <h2 className="title">Tested on {rows.length} awkward days</h2>
      <div className="mt-8 grid gap-10 sm:grid-cols-2 sm:gap-16">
        {([['agent', 'The agent', 'var(--color-gold)'], ['rules', 'Fixed rules, same tools', 'var(--color-tomato)']] as const).map(([who, name, colour]) => (
          <div key={who}>
            <p className="flex items-baseline gap-4"><span className="font-display text-8xl leading-none">{right(who)}</span><span className="text-xl">{name}</span></p>
            <Strands rows={rows} who={who} colour={colour} />
          </div>
        ))}
      </div>
      <p className="mt-10 max-w-[68ch] text-pretty">One strand is one day. A day is right when the final calendar and the way it got there are both correct. The days were written by an AI, not taken from a real salon, so real clients will be harder. Measured {score.date} with {score.model}.</p>
      <details className="mt-4">
        <summary className="min-h-11 cursor-pointer font-bold underline underline-offset-4">See every day tested</summary>
        <table className="mt-3 w-full max-w-3xl text-left">
          <thead><tr className="border-b border-pink/50"><th className="py-2 pr-4">What happens</th><th className="pr-4">Agent</th><th>Rules</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.name} className="border-b border-pink/20"><td className="py-2 pr-4">{r.name}</td><td className={`pr-4 ${r.agent ? '' : 'font-bold text-gold'}`}>{r.agent ? 'Right' : 'Wrong'}</td><td className={r.rules ? '' : 'font-bold text-gold'}>{r.rules ? 'Right' : 'Wrong'}</td></tr>)}</tbody>
        </table>
      </details>
    </section>
  )
}
