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
      <Day first={started ? saved : newDay()} started={started}>
        <div className="bg-ink text-pink">
          <Score />
          <section className="wrap pb-16 sm:pb-24">
            <h2 className="title">Who does what</h2>
            <dl className="mt-8 grid gap-8 md:grid-cols-3 md:gap-12">{parts.map(([who, what]) => <div key={who}><dt className="font-display text-2xl text-gold">{who}</dt><dd className="mt-2 text-pretty">{what}</dd></div>)}</dl>
          </section>
        </div>
      </Day>
      <footer className="bg-ink text-pink"><p className="wrap pb-10">{salon.name} and its clients are invented, and nothing is really sent. A Bytes and Blueprints demo.</p></footer>
    </>
  )
}
