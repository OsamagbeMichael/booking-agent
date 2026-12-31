import { clock12, type World } from '@/lib/rules'
import { services } from '@/lib/salon'

const ended = { cancelled: '', declined: 'Said no', expired: 'Didn’t answer', stopped: 'Asked for no messages', skipped: 'Not this time' }

export function WaitingList({ world }: { world: World }) {
  const people = [...world.list].sort((a, b) => b.waitingDays - a.waitingDays)
  return (
    <section className="bg-cape text-pink">
      <div className="wrap py-16 sm:py-24">
        <h2 className="title">The waiting list</h2>
        <ul className="mt-10 grid gap-x-12 gap-y-9 sm:grid-cols-2 xl:grid-cols-3">
          {people.map((c) => {
            const v = world.visits.findLast((x) => x.clientId === c.id), s = services[c.service]
            const now = v?.state === 'booked' ? `Booked, ${clock12(v.start)}` : v?.state === 'held' ? 'Being offered a time' : world.stops.includes(c.id) ? 'Asked for no messages' : v?.ended ? ended[v.ended] : null
            return (
              <li key={c.id} className="leading-snug">
                <p className="font-display text-3xl leading-tight">{c.name}</p>
                {now && <p className={`mt-1 w-fit rounded-full px-3 py-0.5 font-bold ${v?.state === 'held' ? 'bg-cream text-ink' : v?.state === 'booked' ? 'bg-gold text-ink' : 'bg-ink'}`}>{now}</p>}
                <p className="mt-2">{s.en}, {s.minutes} minutes. Free {clock12(c.from)} to {clock12(c.to)}.</p>
                <p lang={c.lang} className="mt-1 text-xl italic">“{c.note}”</p>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
