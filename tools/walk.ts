/** Every branch of the opening gap that we record: who answers what, in which order. */
import { approve, cancel, newDay, reply, silence, skip } from '../src/lib/events.ts'
import { quickText, type QuickReply } from '../src/lib/replies.ts'
import { FIRST_CANCEL } from '../src/lib/salon.ts'
import { clientById, type World } from '../src/lib/rules.ts'

const FULL: QuickReply[] = ['yes', 'no', 'three', 'trick', 'stop']
export const opening = () => cancel(newDay(), FIRST_CANCEL, 1)

/** The worlds that can follow from one that is waiting. Deep branches only follow the likely answers. */
export function next(world: World, path: string[]): { path: string[]; world: World }[] {
  if (world.gap!.state !== 'waiting') return []
  const depth = path.length
  if (depth > 3) return []
  const drafts = world.visits.filter((v) => v.state === 'held' && v.stage === 'draft')
  const from = drafts.length ? approve(world) : world
  const out: { path: string[]; world: World }[] = []
  const add = (name: string, w: World) => out.push({ path: [...path, name], world: w })
  const waiting = from.visits.filter((v) => v.state === 'held' && v.stage === 'sent')
  const main = ['no', 'three', 'silence'].some((k) => path[0]?.endsWith(k))
  const kinds: QuickReply[] = depth === 0 ? FULL : depth === 1 && main ? ['yes', 'no', 'three'] : ['yes']
  for (const v of waiting) for (const kind of kinds) add(`${v.clientId} ${kind}`, reply(from, v.clientId!, quickText(kind, clientById(from, v.clientId!)!)))
  if (waiting.length && (depth === 0 || (depth === 1 && main))) add('silence', silence(from))
  if (depth === 0) for (const v of drafts) add(`skip ${v.clientId}`, skip(world, v.clientId!))
  return out
}
