/** Picks the next step with fixed rules when no AI is available. Same tools, same refusals. It is also what the agent is scored against. */
import { chairById, services } from './salon.ts'
import { clock12, clock24, freeTimes, offersTo, saysNo, saysYes, whyNot, type Visit, type World } from './rules.ts'
import type { Call } from './tools.ts'

export function backupStep(world: World): Call {
  const gap = world.gap!, held = world.visits.filter((v) => v.state === 'held')

  const answered = held.find((v) => v.stage === 'answered')
  if (answered) {
    const client = answered.clientId!
    if (saysYes(answered.reply!)) return { tool: 'book', args: { client, why: 'A plain yes' } }
    if (saysNo(answered.reply!)) return { tool: 'let_go', args: { client, why: 'A plain no' } }
    return { tool: 'wait', args: { message: `${answered.name} wrote something only a person should read. Book it or let it go.`, why: 'Fixed rules can only read a plain yes or no' } }
  }

  const bare = held.find((v) => v.stage === 'held')
  if (bare) return { tool: 'draft_offer', args: { client: bare.clientId, text: template(world, bare), why: 'The standard message' } }

  // the longest visit that fits, then whoever has waited longest
  const best = freeTimes(world.visits, gap.chair, gap.start, gap.end)
    .flatMap((f) => world.list.flatMap((c) => {
      for (let start = Math.ceil(f.start / 15) * 15; start + services[c.service].minutes <= f.end; start += 15) {
        if (!offersTo(world, c.id).length && !whyNot(world, c.id, gap.chair, start).length) return [{ c, start }]
      }
      return []
    }))
    .sort((a, b) => services[b.c.service].minutes - services[a.c.service].minutes || b.c.waitingDays - a.c.waitingDays)[0]
  if (best) return { tool: 'hold_slot', args: { client: best.c.id, chair: gap.chair, start: clock24(best.start), why: `Longest visit that fits, waiting ${best.c.waitingDays} days` } }

  if (held.some((v) => v.stage === 'draft')) return { tool: 'wait', args: { message: 'Ready for you to read.', why: 'Nothing goes out without a yes' } }
  if (held.length) return { tool: 'wait', args: { message: 'Waiting for an answer.', why: 'The hold is still running' } }
  const filled = !freeTimes(world.visits, gap.chair, gap.start, gap.end).length
  return { tool: 'close_gap', args: { message: filled ? 'The gap is full again.' : 'Nobody else on the list fits.', why: 'Nothing left to try' } }
}

function template(world: World, v: Visit) {
  const client = world.list.find((c) => c.id === v.clientId)!, s = services[v.service], chair = chairById(v.chair)!.name, first = v.name.split(' ')[0]
  return client.lang === 'fr'
    ? `Bonjour ${first}, une place est libre avec ${chair} à ${Math.floor(v.start / 60)} h ${String(v.start % 60).padStart(2, '0')} aujourd'hui pour votre ${s.fr.toLowerCase()}, ${s.price} $. Est-ce que ça vous convient?`
    : `Hi ${first}, ${chair} has a free chair at ${clock12(v.start)} today for your ${s.en.toLowerCase()}, $${s.price}. Would you like it?`
}
