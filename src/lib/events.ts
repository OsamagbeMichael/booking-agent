/** Everything that happens to the salon from outside: a cancellation, the owner's tap, a client's answer, time passing. */
import { alreadyStopped, chairById, salon, services, START_CLOCK, todaysBook, waitingList } from './salon.ts'
import { clock24, HOLD_MINUTES, live, saysStop, STEPS_PER_GAP, STEPS_PER_TURN, type Visit, type World } from './rules.ts'
import { plain, stillFree, stopClient } from './tools.ts'

export class NotAllowed extends Error {}

export function newDay(): World {
  return {
    clock: START_CLOCK, list: waitingList, stops: [...alreadyStopped], gap: null, log: [],
    visits: todaysBook.map(([chair, start, name, service], i) => ({
      id: i + 1, chair, start, end: start + services[service].minutes, name, service, state: 'booked', clientId: null, run: null, round: 1, stage: 'done', drafts: 0,
      text: null, why: null, expires: null, reply: null, ended: null,
    })),
  }
}

const note = (world: World, result: string) => world.log.push({ by: 'event', clock: world.clock, tool: null, args: {}, why: null, result, ok: true, recorded: false })
const wake = (world: World) => { if (world.gap) Object.assign(world.gap, { state: 'working', message: null }) }

/** A client cancels. Their time becomes the gap, and the agent starts. */
export function cancel(before: World, visit: { chair: string; start: number }, gapId: number): World {
  const world = structuredClone(before)
  if (world.gap && world.gap.state !== 'closed') throw new NotAllowed('Finish this gap first.')
  const v = world.visits.find((x) => x.state === 'booked' && x.chair === visit.chair && x.start === visit.start)
  if (!v) throw new NotAllowed('That visit is not in the book any more.')
  if (v.start <= world.clock) throw new NotAllowed('That visit has already started.')
  Object.assign(v, { state: 'ended', ended: 'cancelled' })
  world.gap = { id: gapId, chair: v.chair, start: v.start, end: v.end, name: v.name, service: v.service, state: 'working', message: null }
  world.log = []
  note(world, `${v.name} cancelled ${services[v.service].en}, ${clock24(v.start)} to ${clock24(v.end)} with ${chairById(v.chair)!.name}. That is a gap of ${v.end - v.start} minutes.`)
  return world
}

/** The owner approves every draft that is ready. Only now does a message count as sent, and the hold starts again from here. */
export function approve(before: World, edits: Record<string, string> = {}): World {
  const world = structuredClone(before)
  const drafts = world.visits.filter((v) => v.state === 'held' && v.stage === 'draft')
  if (!drafts.length || world.gap?.state !== 'waiting') throw new NotAllowed('There is nothing to approve.')
  world.clock += 1
  for (const v of drafts) {
    const away = world.list.find((c) => c.id === v.clientId)?.away ?? 0
    if (v.start < world.clock + away) throw new NotAllowed(`It is too late for ${v.name} to get here. Skip this one.`)
    const text = edits[v.clientId!]?.trim()
    if (text !== undefined && (text.length < 1 || text.length > 500)) throw new NotAllowed('Keep the message between 1 and 500 characters.')
    Object.assign(v, { stage: 'sent', text: text ?? v.text, expires: world.clock + HOLD_MINUTES })
  }
  note(world, `${salon.owner} approved. Sent to ${drafts.map((v) => `${v.name} (${v.clientId}): "${plain(v.text!)}"`).join(' and ')}. Held until ${clock24(world.clock + HOLD_MINUTES)}.`)
  return world
}

const heldFor = (world: World, clientId: string, stages: Visit['stage'][]) => {
  const v = world.visits.find((x) => x.clientId === clientId && x.state === 'held' && stages.includes(x.stage))
  if (!v) throw new NotAllowed('That offer is already over.')
  return v
}

/** The owner says no to one person, or ends an offer by hand. */
export function skip(before: World, clientId: string): World {
  const world = structuredClone(before)
  const v = heldFor(world, clientId, ['draft', 'answered'])
  Object.assign(v, { state: 'ended', stage: 'done', ended: 'skipped' })
  note(world, `${salon.owner} said not to offer this to ${v.name} (${v.clientId}). Still free in the gap: ${stillFree(world)}.`)
  wake(world)
  return world
}

/** The owner reads the answer and books it by hand, for example when the AI is away. */
export function bookByHand(before: World, clientId: string): World {
  const world = structuredClone(before)
  const v = heldFor(world, clientId, ['answered'])
  Object.assign(v, { state: 'booked', stage: 'done', expires: null })
  note(world, `${salon.owner} booked ${v.name} by hand. Still free in the gap: ${stillFree(world)}.`)
  wake(world)
  return world
}

/** A client answers. A plain "stop" is obeyed here, before any AI sees it. */
export function reply(before: World, clientId: string, text: string): World {
  const world = structuredClone(before)
  const v = heldFor(world, clientId, ['sent'])
  world.clock = Math.min(world.clock + 2, v.expires!)
  v.reply = text
  if (saysStop(text)) {
    stopClient(world, clientId)
    note(world, `${v.name} (${clientId}) asked for no more messages. The code has ended the offer and will not write to them again. Still free in the gap: ${stillFree(world)}.`)
  } else {
    v.stage = 'answered'
    note(world, `${v.name} (${clientId}) answered: <reply>${plain(text)}</reply>`)
  }
  wake(world)
  return world
}

/** Nobody answers. The clock jumps to the next hold that runs out, and that time is free again. */
export function silence(before: World): World {
  const world = structuredClone(before)
  const sent = world.visits.filter((v) => v.state === 'held' && v.stage === 'sent')
  if (!sent.length) throw new NotAllowed('Nobody is being waited for.')
  world.clock = Math.min(...sent.map((v) => v.expires!))
  for (const v of sent.filter((x) => x.expires! <= world.clock)) {
    Object.assign(v, { state: 'ended', stage: 'done', ended: 'expired' })
    note(world, `${v.name} (${v.clientId}) did not answer, so the hold ran out. Still free in the gap: ${stillFree(world)}.`)
  }
  wake(world)
  return world
}

/** Tool calls since the last thing that happened, and for the whole gap. */
export function overLimit(world: World) {
  const lastEvent = world.log.findLastIndex((l) => l.by === 'event')
  return world.log.length - 1 - lastEvent >= STEPS_PER_TURN || world.log.filter((l) => l.by !== 'event').length >= STEPS_PER_GAP
}

/** The agent has used up its steps. Drafts stay, half-made holds go, and the owner takes over. */
export function handOver(before: World): World {
  const world = structuredClone(before)
  for (const v of world.visits) if (v.state === 'held' && v.stage === 'held') Object.assign(v, { state: 'ended', stage: 'done', ended: 'skipped' })
  const open = world.visits.some((v) => v.state === 'held')
  Object.assign(world.gap!, { state: open ? 'waiting' : 'closed', message: `I've used all my steps on this gap. Over to you, ${salon.owner}.` })
  note(world, 'The step limit was reached, so the agent was stopped.')
  return world
}

export const gapIsFull = (world: World) => !!world.gap && !world.visits.some((v) => live(v) && v.state === 'held') && stillFree(world) === 'nothing'
