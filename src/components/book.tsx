'use client'

import { live, type Visit, type World } from '@/lib/rules'
import { chairs, CLOSES, OPENS, services } from '@/lib/salon'
import { clock12 } from '@/lib/rules'
import { TALL } from '@/lib/hair'
import { Clips, Length, Tie } from './lock'

export const pct = (t: number) => `${((t - OPENS) / TALL) * 100}%`
const hours = Array.from({ length: (CLOSES - OPENS) / 60 + 1 }, (_, i) => OPENS + i * 60)
export const first = (name: string) => name.split(' ')[0]

/** The salon's day. Each chair is a lock of hair and time runs down it: visits are lengths, a cancellation is a cut. */
export function Book({ world, growing, falling, onCancel }: { world: World; growing: Set<number>; falling: Visit[]; onCancel?: (v: Visit) => void }) {
  const gap = world.gap?.state === 'closed' ? null : world.gap
  return (
    <section aria-label="Today at the salon" className="book">
      <div className="mb-3 grid grid-cols-[2.1rem_repeat(4,minmax(0,1fr))] sm:grid-cols-[3rem_repeat(4,minmax(0,1fr))]">
        <span />
        {chairs.map((c) => <h2 key={c.id} className="font-display text-xl leading-tight sm:text-4xl">{c.name}</h2>)}
      </div>
      <div className="relative grid h-[560px] grid-cols-[2.1rem_repeat(4,minmax(0,1fr))] sm:h-[720px] sm:grid-cols-[3rem_repeat(4,minmax(0,1fr))]">
        <div aria-hidden className="relative text-sm tabular-nums sm:text-base">
          {hours.filter((h) => Math.abs(h - world.clock) > 14).map((h) => <span key={h} className="absolute left-0 -translate-y-1/2" style={{ top: pct(h) }}>{clock12(h).replace(':00', '')}</span>)}
          <span className="now absolute left-0 -translate-y-1/2 font-bold" style={{ top: pct(world.clock) }}>{clock12(world.clock)}</span>
        </div>
        {chairs.map((c, seed) => {
          const visits = world.visits.filter((v) => v.chair === c.id && live(v)).sort((a, b) => a.start - b.start)
          return (
            <div key={c.id} className="relative">
              <svg aria-hidden viewBox={`0 0 100 ${TALL}`} preserveAspectRatio="none" className="absolute inset-y-0 left-0 h-full w-[38%] overflow-visible sm:w-[46%]">
                {visits.slice(1).map((v, i) => {
                  const before = visits[i], inGap = gap?.chair === c.id && before.end < gap.end && v.start > gap.start
                  return v.start > before.end && v.start - before.end <= 60 && !inGap && <Tie key={v.id} from={before.end} to={v.start} tone={before.name} seed={seed} />
                })}
                {visits.map((v) => <Length key={`${v.id}-${v.state}`} visit={v} seed={seed} mode={v.state === 'held' ? 'held' : growing.has(v.id) ? 'grow' : 'still'} />)}
                {falling.filter((v) => v.chair === c.id).map((v) => <Length key={`fall-${v.id}`} visit={v} seed={seed} mode="fall" />)}
                {visits.filter((v) => v.state === 'held').map((v) => <Clips key={`clip-${v.id}`} from={v.start} to={v.end} seed={seed} />)}
              </svg>
              <ul className="absolute inset-y-0 right-0 left-[43%] sm:left-[51%]">
                {visits.map((v) => <Label key={v.id} visit={v} clock={world.clock} onCancel={v.state === 'booked' && v.start > world.clock ? onCancel : undefined} />)}
                {gap?.chair === c.id && !visits.some((v) => v.start < gap.end && v.end > gap.start) && (
                  <li className="absolute inset-x-0 leading-tight" style={{ top: pct(gap.start) }}>
                    <span className="block pt-1 font-display text-lg sm:text-3xl">Empty</span>
                    <span className="block text-sm tabular-nums sm:text-base">{clock12(gap.start)} to {clock12(gap.end)}</span>
                  </li>
                )}
              </ul>
            </div>
          )
        })}
        <div aria-hidden className="now pointer-events-none absolute right-0 left-[2.4rem] border-t-[3px] border-ink sm:left-[3rem]" style={{ top: pct(world.clock) }} />
      </div>
    </section>
  )
}

function Label({ visit: v, clock, onCancel }: { visit: Visit; clock: number; onCancel?: (v: Visit) => void }) {
  const text = (
    <>
      <span className="block truncate text-[0.9rem] font-bold sm:text-[1.1rem]"><span className="xl:hidden">{first(v.name)}</span><span className="hidden xl:inline">{v.state === 'held' ? first(v.name) : v.name}</span></span>
      <span className="block text-[0.8rem] tabular-nums sm:text-[0.95rem]">{clock12(v.start)}<span className="hidden xl:inline"> {services[v.service].en}</span></span>
    </>
  )
  const top = v.end - clock > 40 ? Math.max(v.start, clock) : v.start // the name of someone in the chair stays below the time line
  const box = { top: pct(top), height: `${((v.end - top) / TALL) * 100}%` }
  if (v.state === 'held') return <li className="absolute inset-x-0 pt-1 leading-tight" style={box}>{text}<span className="mt-1 block w-fit rounded-full bg-cream px-2 text-[0.8rem] font-bold sm:px-3 sm:text-base">Held</span></li>
  return (
    <li className="absolute inset-x-0 leading-tight" style={box}>
      {onCancel
        ? <button type="button" onClick={() => onCancel(v)} aria-label={`Cancel ${v.name}, ${clock12(v.start)}`} title="Cancel this visit" className="visit block min-h-9 w-full cursor-pointer pt-1 text-left">{text}</button>
        : <span className="block pt-1">{text}</span>}
    </li>
  )
}
