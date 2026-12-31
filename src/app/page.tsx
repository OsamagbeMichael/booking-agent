import { cookies } from 'next/headers'
import { Day } from '@/components/day'
import { Score } from '@/components/score'
import { newDay } from '@/lib/events'
import { salon } from '@/lib/salon'
import { loadWorld } from '@/lib/store'

const parts = [
  ['The agent', 'Chooses its own next step: read the day, search the list, hold a time, write a message, or stop and ask.'],
  ['Fixed rules', 'Refuse a double booking, a wrong price, a second offer to the same person, and any message after a stop.'],
  [salon.owner, 'Says yes before anything counts as sent, and decides whatever the agent can’t.'],
]

export default async function Page() {
  const id = (await cookies()).get('salon_day')?.value
  const saved = id && /^[0-9a-f-]{36}$/.test(id) ? await loadWorld(id) : null
  const started = !!saved?.gap
  return (
    <>
      <header className="wrap flex items-baseline justify-between pt-5"><p className="text-2xl font-bold tracking-tight">{salon.name}</p><p>Hair salon, Ottawa</p></header>
      <Day first={started ? saved : newDay()} started={started}>
        <section className="mt-16">
          <h2 className="text-3xl font-bold">Who does what</h2>
          <dl className="mt-4 grid gap-6 md:grid-cols-3 md:gap-10">{parts.map(([who, what]) => <div key={who}><dt className="text-xl font-bold">{who}</dt><dd className="mt-1 text-pretty">{what}</dd></div>)}</dl>
        </section>
        <Score />
      </Day>
      <footer className="wrap pb-10 text-soft">{salon.name} and its clients are invented, and nothing is really sent. A Bytes and Blueprints demo.</footer>
    </>
  )
}
