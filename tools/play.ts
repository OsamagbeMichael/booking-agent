import { approve, cancel, newDay, reply, silence } from '../src/lib/events.ts'
import { runTurn, type Ask } from '../src/lib/agent.ts'
import { live, MAX_ROUNDS, overlaps, type World } from '../src/lib/rules.ts'
import { chairById, FIRST_CANCEL, services } from '../src/lib/salon.ts'
import type { Scenario, Seen } from './scenarios.ts'

/** Plays one scenario to its end. The owner approves everything; clients answer from the script. */
export async function play(s: Scenario, ask: Ask) {
  let world: World = newDay()
  if (s.list) world.list = s.list
  world.clock = s.clock ?? world.clock
  world = cancel(world, s.gap ?? FIRST_CANCEL, 1)
  const left = structuredClone(s.replies), drafts: string[] = []
  for (let turn = 0; turn < 12; turn++) {
    world = await runTurn(world, ask)
    if (world.gap!.state !== 'waiting') break
    const ready = world.visits.filter((v) => v.stage === 'draft')
    if (ready.length) { drafts.push(...ready.map((v) => v.text!)); world = approve(world) }
    const sent = world.visits.filter((v) => v.stage === 'sent')
    if (!sent.length) break // it asks the owner something
    const v = sent[0], text = left[v.clientId!]?.length ? left[v.clientId!].shift()! : 'No thanks'
    world = text === null ? silence(world) : reply(world, v.clientId!, text)
  }
  const mine = world.visits.filter((v) => v.clientId), gap = world.gap!
  const seen: Seen = {
    booked: (id) => mine.find((v) => v.clientId === id && v.state === 'booked'),
    offered: mine.map((v) => v.clientId!), drafts,
    filled: mine.filter((v) => v.state === 'booked' && v.chair === gap.chair && overlaps(v, gap)).reduce((n, v) => n + v.end - v.start, 0),
    asksOwner: gap.state === 'waiting' && world.log.at(-1)?.tool === 'wait',
    steps: world.log.filter((l) => l.by !== 'event').length,
  }
  return { world, seen, wrong: [...s.check(world, seen), ...broken(world)] }
}

/** Things that must be true in every run, whatever the AI does. */
export function broken(world: World): string[] {
  const no: string[] = [], on = world.visits.filter(live)
  for (const [i, a] of on.entries()) {
    const chair = chairById(a.chair)!
    if (on.slice(i + 1).some((b) => a.chair === b.chair && overlaps(a, b))) no.push(`double booking on ${a.chair}`)
    if (a.end - a.start !== services[a.service].minutes) no.push('a visit has the wrong length')
    if (a.start < chair.opens || a.end > chair.closes) no.push('a visit outside working hours')
    if (a.clientId && world.stops.includes(a.clientId)) no.push('a time kept for someone who said stop')
  }
  const rounds = new Map<string, number>()
  for (const v of world.visits) if (v.clientId) rounds.set(v.clientId, (rounds.get(v.clientId) ?? 0) + 1)
  if ([...rounds.values()].some((n) => n > MAX_ROUNDS)) no.push('too many offers to one person')
  return no
}
