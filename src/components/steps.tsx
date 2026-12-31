import { clock12, type Line, type World } from '@/lib/rules'
import { first } from './book'

const time = (t: unknown) => { const [h, m] = String(t).split(':').map(Number); return clock12(h * 60 + m) }

/** One tool call, in the owner's words. */
export function said(l: Line, world: World): string {
  const who = first(world.list.find((c) => c.id === l.args.client)?.name ?? 'someone'), chair = String(l.args.chair ?? '')
  const where = `${time(l.args.start)} with ${chair.charAt(0).toUpperCase()}${chair.slice(1)}`
  switch (l.tool) {
    case 'read_calendar': return 'Looked at every chair'
    case 'search_waiting_list': return 'Read the waiting list'
    case 'check_fit': return `Tested ${who} at ${where}`
    case 'hold_slot': return `Held ${where} for ${who}`
    case 'draft_offer': return `Wrote to ${who}`
    case 'book': return `Booked ${who}`
    case 'let_go': return `Ended ${who}'s offer`
    case 'stop_messages': return `No more messages to ${who}`
    case 'wait': return 'Stopped to wait'
    case 'close_gap': return 'Finished'
    default: return 'Tried something that does not exist'
  }
}

/** Events are written for the agent, with ids and quotes. This is the same line for a person. */
const event = (text: string) => text.replace(/ \([a-z]+\)/g, '').replace(/<reply>(.*)<\/reply>/, '“$1”').replace(/ Still free in the gap:.*$/, '').replace(/\b(\d{1,2}):(\d{2})\b/g, (t) => time(t))

/** The trace: every step, why it was taken, and any refusal. */
export function Steps({ world }: { world: World }) {
  return (
    <ol className="space-y-3">
      {world.log.map((l, i) => (
        <li key={i} className="arrive grid grid-cols-[3.2rem_1fr] gap-x-2 leading-snug">
          <span className="tabular-nums text-soft">{clock12(l.clock)}</span>
          {l.by === 'event'
            ? <span className="[overflow-wrap:anywhere]">{event(l.result)}</span>
            : (
              <div>
                <span className="font-bold">{said(l, world)}</span>{l.by === 'rules' && <span className="text-soft"> (fixed rules)</span>}
                {l.why && <span className="block text-pretty text-soft">{l.why}</span>}
                {!l.ok && <span className="block font-semibold text-cut">{event(l.result)}</span>}
              </div>
            )}
        </li>
      ))}
    </ol>
  )
}
