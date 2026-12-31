import { clock12, type World } from '@/lib/rules'
import { services } from '@/lib/salon'

const ended = { cancelled: '', declined: 'Said no', expired: 'Didn’t answer', stopped: 'Asked for no messages', skipped: 'Not this time' }

export function WaitingList({ world }: { world: World }) {
  const people = [...world.list].sort((a, b) => b.waitingDays - a.waitingDays)
  return (
    <section className="mt-14">
      <h2 className="text-3xl font-bold">The waiting list</h2>
      <ul className="mt-4 grid gap-x-10 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
        {people.map((c) => {
          const v = world.visits.findLast((x) => x.clientId === c.id), s = services[c.service]
          const now = v?.state === 'booked' ? `Booked, ${clock12(v.start)}` : v?.state === 'held' ? 'Being offered a time' : world.stops.includes(c.id) ? 'Asked for no messages' : v?.ended ? ended[v.ended] : null
          return (
            <li key={c.id} className="leading-snug">
              <p className="flex flex-wrap items-baseline gap-x-3"><b className="text-xl">{c.name}</b>{now && <span className={`font-semibold ${v?.state === 'held' ? 'text-jar' : ''}`}>{now}</span>}</p>
              <p>{s.en}, {s.minutes} minutes. Free {clock12(c.from)} to {clock12(c.to)}.</p>
              <p lang={c.lang} className="text-soft">“{c.note}”</p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
