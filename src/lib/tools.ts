import { z } from 'zod'
import { chairById, chairs, services } from './salon.ts'
import { clientById, clock24, draftProblems, freeTimes, HOLD_MINUTES, live, MAX_DRAFTS, offersTo, openOffer, saysNo, whyNot, type World } from './rules.ts'

const why = z.string().min(3).max(200).describe('One short sentence for the owner: why this step')
const client = z.string().describe('The id from the waiting list, like "noor"')
const chair = z.enum(chairs.map((c) => c.id) as [string, ...string[]])
const start = z.string().regex(/^\d{1,2}:\d{2}$/).describe('24-hour time, like "15:00"')

/** The agent's whole world: these ten tools and nothing else. */
export const tools = {
  read_calendar: { about: 'See the free times on every chair and what each stylist can do.', args: z.object({ why }) },
  search_waiting_list: { about: 'See who is waiting for a service of this length or shorter.', args: z.object({ max_minutes: z.number().int().positive(), why }) },
  check_fit: { about: 'Test one person at one time on one chair. Says every reason it would be refused.', args: z.object({ client, chair, start, why }) },
  hold_slot: { about: `Keep a time for one person for ${HOLD_MINUTES} minutes. If they asked for another time, this moves their hold.`, args: z.object({ client, chair, start, why }) },
  draft_offer: { about: 'Write the message to someone you hold a time for, or answer their question. The owner reads it before it goes.', args: z.object({ client, text: z.string(), why }) },
  book: { about: 'Book the held time after the person has clearly said yes to it.', args: z.object({ client, why }) },
  let_go: { about: "End someone's offer and free the time, for example after a no.", args: z.object({ client, why }) },
  stop_messages: { about: 'Use when a person does not want messages from the salon any more. It cannot be undone.', args: z.object({ client, why }) },
  wait: { about: 'Stop and wait for the owner to approve drafts, for a client to answer, or for the owner to decide something you cannot. Say which.', args: z.object({ message: z.string().min(3).max(240), why }) },
  close_gap: { about: 'Finish: the gap is filled, or nobody else fits.', args: z.object({ message: z.string().min(3).max(240), why }) },
} as const
export type ToolName = keyof typeof tools
export type Call = { tool: ToolName; args: Record<string, unknown> }

const minutes = (time: string) => { const [h, m] = time.split(':').map(Number); return h * 60 + m }
class Refused extends Error {}

/**
 * Runs one tool call. The old world goes in, a new world and an answer come out; nothing else is touched.
 * A refusal is an answer too: the agent reads why, and tries something else.
 */
export function runTool(before: World, call: { tool: string; args: unknown }, by: 'ai' | 'rules', recorded = false): World {
  const world = structuredClone(before)
  const tool = tools[call.tool as ToolName]
  const parsed = tool?.args.safeParse(call.args)
  let ok = true, result: string
  try {
    if (!tool) throw new Refused(`there is no tool called ${String(call.tool).slice(0, 40)}`)
    if (!parsed!.success) throw new Refused(parsed!.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '))
    if (world.gap?.state !== 'working') throw new Refused('no gap is open')
    result = act(world, { tool: call.tool as ToolName, args: parsed!.data })
  } catch (error) {
    if (!(error instanceof Refused)) throw error
    ok = false
    result = `Refused: ${error.message}.`
  }
  const args = { ...((parsed?.success ? parsed.data : call.args) as Record<string, unknown>) }
  const reason = typeof args.why === 'string' ? args.why.slice(0, 200) : null
  delete args.why
  // a refused call must leave the world exactly as it was
  const next = ok ? world : structuredClone(before)
  next.log.push({ by, clock: before.clock, tool: call.tool, args, why: reason, result, ok, recorded })
  return next
}

function act(world: World, call: Call): string {
  const gap = world.gap!, a = call.args as { client: string; chair: string; start: string; text: string; message: string; max_minutes: number }
  const known = () => clientById(world, a.client) ?? refuse(`nobody called "${a.client}" is on the waiting list`)
  const held = () => { known(); return openOffer(world, a.client) ?? refuse(`${known().name} has no time held. Use hold_slot first`) }

  switch (call.tool) {
    case 'read_calendar':
      return chairs.map((c) => {
        const free = freeTimes(world.visits, c.id, Math.max(c.opens, world.clock), c.closes)
        return `${c.id}: does ${c.skills.join(', ')}. Free ${free.map((f) => `${clock24(f.start)}-${clock24(f.end)} (${f.end - f.start} min)`).join(', ') || 'never'}.`
      }).join('\n')

    case 'search_waiting_list': {
      const left = world.list.filter((c) => world.stops.includes(c.id)).length
      const people = world.list.filter((c) => !world.stops.includes(c.id) && !world.visits.some((v) => live(v) && v.clientId === c.id)
        && !offersTo(world, c.id).length && services[c.service].minutes <= a.max_minutes)
      const rows = people.map((c) => {
        const s = services[c.service]
        return `${c.id}: ${c.name}. ${s.en}, ${s.minutes} min, $${s.price}, needs ${s.needs}. Free ${clock24(c.from)}-${clock24(c.to)}, ${c.away} min away, waiting ${c.waitingDays} days, ${c.lang === 'fr' ? 'French' : 'English'}${c.only ? `, only ${c.only.join(' or ')}` : ''}. <note>${plain(c.note)}</note>`
      })
      return `${rows.join('\n') || 'Nobody left who needs that long or less.'}${left ? `\n${left} left out: asked for no messages.` : ''}`
    }

    case 'check_fit': {
      const no = whyNot(world, a.client, a.chair, minutes(a.start))
      if (no.length) return `Does not fit: ${no.join('; ')}.`
      const s = services[known().service]
      return `Fits: ${a.start} to ${clock24(minutes(a.start) + s.minutes)}, $${s.price}.`
    }

    case 'hold_slot': {
      const no = whyNot(world, a.client, a.chair, minutes(a.start))
      if (no.length) refuse(no.join('; '))
      const c = known(), from = minutes(a.start), to = from + services[c.service].minutes, round = offersTo(world, c.id).length + 1
      const old = openOffer(world, c.id)
      if (old) Object.assign(old, { state: 'ended', stage: 'done', ended: 'declined' })
      world.visits.push({
        id: 0, chair: a.chair, start: from, end: to, name: c.name, service: c.service, state: 'held', clientId: c.id, run: gap.id, round, stage: 'held', drafts: 0,
        text: null, why: String(call.args.why), expires: world.clock + HOLD_MINUTES, reply: old?.reply ?? null, ended: null,
      })
      return `Held ${a.start} to ${clock24(to)} with ${chairById(a.chair)!.name} for ${c.name}, until ${clock24(world.clock + HOLD_MINUTES)}. Still free in the gap: ${stillFree(world)}.`
    }

    case 'draft_offer': {
      const v = held(), c = known(), text = a.text.trim()
      if (v.stage === 'sent') refuse(`${c.name} hasn't answered yet`)
      if (v.drafts >= MAX_DRAFTS) refuse(`${c.name} has had ${MAX_DRAFTS} messages. Leave it to the owner with wait`)
      const no = draftProblems(text, v, c)
      if (no.length) refuse(no.join('; '))
      Object.assign(v, { stage: 'draft', text, drafts: v.stage === 'draft' ? v.drafts : v.drafts + 1 })
      return 'Draft ready for the owner. It has not been sent.'
    }

    case 'book': {
      const v = held(), c = known()
      if (v.stage !== 'answered' || !v.reply) refuse(`${c.name} hasn't said yes to this time`)
      if (saysNo(v.reply!)) refuse(`${c.name} said no`)
      if (v.expires! < world.clock) refuse('the hold has run out')
      Object.assign(v, { state: 'booked', stage: 'done', expires: null })
      return `Booked ${c.name}, ${clock24(v.start)} to ${clock24(v.end)} with ${chairById(v.chair)!.name}. Still free in the gap: ${stillFree(world)}.`
    }

    case 'let_go': {
      const v = held()
      if (v.stage === 'sent') refuse(`${known().name} is still thinking. Their hold ends by itself at ${clock24(v.expires!)}`)
      Object.assign(v, { state: 'ended', stage: 'done', ended: 'declined' })
      return `${known().name}'s offer is over. Still free in the gap: ${stillFree(world)}.`
    }

    case 'stop_messages': {
      const c = known()
      if (!offersTo(world, c.id).some((v) => v.reply)) refuse(`${c.name} hasn't written anything`)
      stopClient(world, c.id)
      return `${c.name} gets no more messages. Still free in the gap: ${stillFree(world)}.`
    }

    case 'wait': {
      const open = world.visits.filter((v) => v.state === 'held')
      const bare = open.find((v) => v.stage === 'held')
      if (bare) refuse(`${bare.name} has a time held but no message. Use draft_offer or let_go`)
      if (!open.length) refuse('there is nothing to wait for. Try someone else, or use close_gap')
      Object.assign(gap, { state: 'waiting', message: a.message })
      return 'Waiting.'
    }

    case 'close_gap': {
      const open = world.visits.find((v) => v.state === 'held')
      if (open) refuse(`${open.name} still has a time held`)
      Object.assign(gap, { state: 'closed', message: a.message })
      return `Closed. Still free in the gap: ${stillFree(world)}.`
    }
  }
}

function refuse(reason: string): never { throw new Refused(reason) }

/** People can type our own tags. Without angle brackets they are just words. */
export const plain = (text: string) => text.replace(/[<>]/g, ' ')

export function stillFree(world: World) {
  const { chair, start, end } = world.gap!
  return freeTimes(world.visits, chair, Math.max(start, world.clock), end).map((f) => `${clock24(f.start)}-${clock24(f.end)} (${f.end - f.start} min)`).join(', ') || 'nothing'
}

/** End everything for this person, now and for later gaps. */
export function stopClient(world: World, id: string) {
  if (!world.stops.includes(id)) world.stops.push(id)
  for (const v of world.visits) if (v.clientId === id && v.state === 'held') Object.assign(v, { state: 'ended', stage: 'done', ended: 'stopped' })
}
