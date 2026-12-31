/** The fixed rules. No AI in this file, on purpose: who fits, what it costs and when to stop never depend on a guess. */
import { chairById, services, type Client } from './salon.ts'

export const HOLD_MINUTES = 15
/** Tool calls the agent may make before a person has to look, and in total for one gap. */
export const STEPS_PER_TURN = 14
export const STEPS_PER_GAP = 45
/** One offer per person per gap, plus one more only if they asked for another time. */
export const MAX_ROUNDS = 2
export const MAX_DRAFTS = 3

/** held: the chair is kept. draft: waiting for the owner. sent: waiting for the client. answered: waiting for the agent. */
export type Stage = 'held' | 'draft' | 'sent' | 'answered' | 'done'
export type Visit = {
  id: number; chair: string; start: number; end: number; name: string; service: keyof typeof services
  state: 'booked' | 'held' | 'ended'
  /** Empty for people who were already in the book. */
  clientId: string | null; run: number | null; round: number; stage: Stage; drafts: number
  text: string | null; why: string | null; expires: number | null; reply: string | null
  ended: 'cancelled' | 'declined' | 'expired' | 'stopped' | 'skipped' | null
}
export type Gap = { id: number; chair: string; start: number; end: number; name: string; service: keyof typeof services; state: 'working' | 'waiting' | 'closed'; message: string | null }
export type Line = { by: 'event' | 'ai' | 'rules'; clock: number; tool: string | null; args: Record<string, unknown>; why: string | null; result: string; ok: boolean; recorded: boolean }
/** Everything the agent works on. Tools are the only way to change it. */
export type World = { clock: number; list: Client[]; visits: Visit[]; stops: string[]; gap: Gap | null; log: Line[] }

const two = (n: number) => String(n).padStart(2, '0')
/** 24-hour time, for the agent and the log: 15:00 can't be confused with 3 in the morning. */
export const clock24 = (t: number) => `${Math.floor(t / 60)}:${two(t % 60)}`
export const clock12 = (t: number) => `${((Math.floor(t / 60) + 11) % 12) + 1}:${two(t % 60)}`

/** Takes up the chair: booked, or held for someone. */
export const live = (v: Visit) => v.state !== 'ended'
export const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }) => a.start < b.end && b.start < a.end

/** The free stretches of one chair between two times. */
export function freeTimes(visits: Visit[], chair: string, from: number, to: number) {
  const busy = visits.filter((v) => v.chair === chair && live(v)).sort((a, b) => a.start - b.start)
  const free: { start: number; end: number }[] = []
  let t = from
  for (const v of busy) {
    if (v.start > t && t < to) free.push({ start: t, end: Math.min(v.start, to) })
    t = Math.max(t, v.end)
  }
  if (t < to) free.push({ start: t, end: to })
  return free
}

export const clientById = (world: World, id: string) => world.list.find((c) => c.id === id)
export const offersTo = (world: World, id: string) => world.visits.filter((v) => v.clientId === id && v.run === world.gap?.id)
/** The person's offer that is still alive, if any. */
export const openOffer = (world: World, id: string) => world.visits.find((v) => v.clientId === id && v.state === 'held')

/** Every reason this person can't have this chair at this time. An empty list means it fits. */
export function whyNot(world: World, clientId: string, chairId: string, start: number): string[] {
  const client = clientById(world, clientId), chair = chairById(chairId), gap = world.gap
  if (!client) return [`nobody called "${clientId}" is on the waiting list`]
  if (!chair) return [`there is no chair called "${chairId}"`]
  if (!gap) return ['no gap is open']
  if (world.stops.includes(client.id)) return [`${client.name} asked for no more messages`]
  const service = services[client.service], end = start + service.minutes, no: string[] = []
  const slot = { start, end }

  if (!Number.isInteger(start) || start % 15) no.push('visits start on the quarter hour')
  if (!(chair.skills as string[]).includes(service.needs)) no.push(`${chair.name} doesn't do ${service.needs}`)
  if (client.only && !client.only.includes(chair.id)) no.push(`${client.name} only wants ${client.only.map((id) => chairById(id)?.name).join(' or ')}`)
  if (start < chair.opens || end > chair.closes) no.push(`${chair.name} works ${clock24(chair.opens)} to ${clock24(chair.closes)}`)
  // someone who asks for another time has just told us when they are free
  if (!offersTo(world, client.id).length && (start < client.from || end > client.to)) no.push(`${client.name} can only do ${clock24(client.from)} to ${clock24(client.to)}`)
  const soonest = world.clock + client.away + HOLD_MINUTES
  if (start < soonest) no.push(`${client.name} needs until ${clock24(soonest)} to answer and get here`)
  const clash = world.visits.find((v) => live(v) && v.clientId !== client.id && v.chair === chair.id && overlaps(v, slot))
  if (clash) no.push(`${chair.name} has ${clash.name} ${clock24(clash.start)} to ${clock24(clash.end)}`)
  if (world.visits.some((v) => v.clientId === client.id && (v.state === 'booked' || (v.state === 'held' && !v.reply)))) no.push(`${client.name} already has a time today`)

  const before = offersTo(world, client.id)
  if (before.length) {
    const last = before.at(-1)!
    if (before.length >= MAX_ROUNDS) no.push(`${client.name} has had both offers for this gap`)
    else if (!last.reply || saysNo(last.reply)) no.push(`${client.name} has had their one offer for this gap`)
  } else if (chair.id !== gap.chair || start < gap.start || end > gap.end) {
    no.push('a first offer has to be inside the gap')
  }
  return no
}

const flat = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()

/** A plain "stop" is obeyed by code. The AI is not asked. */
export function saysStop(text: string) {
  const plain = flat(text)
  return /^(please )?(stop|unsubscribe|arret|arretez|desabonner|desabonnement)( please| thanks| thank you| merci| svp)?$/.test(plain)
    || /\b(unsubscribe|remove me|take me off|leave me alone|lose my number|laissez moi tranquille|ne m (ecrivez|envoyez) plus|(stop|quit|arretez de) (texting|messaging|contacting|m ecrire|me contacter)|(don t|dont|do not) (text|message|contact) me)\b/.test(plain)
}
/** Plain answers only. "Yes, but at 3?" is neither: that one needs reading. */
export const saysYes = (text: string) => /^(yes|yes please|yes thanks|yep|yeah|ok|okay|perfect|sure|i ll take it|oui|oui merci|oui svp|parfait|d accord)$/.test(flat(text))
export const saysNo = (text: string) => /^(no|nope|no thanks|no thank you|no sorry|sorry no|not today|can t|i can t|non|non merci|non desole|non desolee|pas aujourd hui)$/.test(flat(text))

/** Two different everyday French words are enough to call it French. */
export function isFrench(text: string) {
  const words = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[a-z]+/g) ?? []
  const french = /^(je|tu|vous|nous|est|et|les|une|des|du|pas|non|oui|merci|bonjour|avec|pour|place|libre|heures?|votre|couleur|coupe|rendez|chez|sur|minutes|convient|ca|cela|aujourd|hui|repondez|liberee?|vient|dites|moi)$/
  return new Set(words.filter((w) => french.test(w))).size >= 2
}

/** What stops this message from going to the owner. Prices and times can only be the ones the salon has on file. */
export function draftProblems(text: string, visit: Visit, client: Client): string[] {
  const service = services[visit.service], chair = chairById(visit.chair)!, no: string[] = []
  if (text.length < 20 || text.length > 320) no.push('keep it between 20 and 320 characters')
  if (/[<>]|https?:|www\./i.test(text)) no.push('no links or tags')
  if (/\b(discount|rabais|for free|free of charge|gratuit\w*|half price|moitie prix|guarantee\w*|garanti\w*)\b|%/i.test(text)) no.push('no discounts, free extras or guarantees')
  if (!text.includes(chair.name)) no.push(`name the stylist, ${chair.name}`)

  // Times first (10:30, 10h30, 10 h 30, 3 pm), then whatever numbers are left.
  const times: number[] = []
  const rest = text.replace(/(\d{1,2})\s*(?::|h)\s*(\d{2})(?!\d)|(\d{1,2})\s*h(?![a-z])|(\d{1,2})\s*(?:am|pm|a\.m\.|p\.m\.)/gi, (_, h, m, hOnly, h12) => {
    times.push(at12(Number(h ?? hOnly ?? h12), Number(m ?? 0)))
    return ' '
  })
  if (!times.includes(at12(Math.floor(visit.start / 60), visit.start % 60))) no.push(`say the start time, ${clock24(visit.start)}`)
  // A client's own words may name other times ("not 3:00"), so those are allowed back.
  const said = visit.reply ? [...visit.reply.matchAll(/\d{1,2}(?::(\d{2}))?/g)].map((m) => at12(parseInt(m[0]), Number(m[1] ?? 0))) : []
  const known = [visit.start, visit.end].map((t) => at12(Math.floor(t / 60), t % 60))
  if (times.some((t) => !known.includes(t) && !said.includes(t))) no.push(`the only times are ${clock24(visit.start)} to ${clock24(visit.end)}`)
  const strange = (rest.match(/\d+(?:[.,]\d+)?/g) ?? []).filter((n) => !([service.price, service.minutes] as number[]).includes(Number(n.replace(',', '.'))))
  if (strange.length) no.push(`${strange.join(', ')} is not on file. The price is $${service.price} and it takes ${service.minutes} minutes`)

  // "$90" is wrong even when the visit takes 90 minutes
  const money = [...rest.matchAll(/\$\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*(?:\$|dollars)/gi)].map((m) => Number((m[1] ?? m[2]).replace(',', '.')))
  if (money.some((n) => n !== service.price)) no.push(`the only price is $${service.price}`)

  if (client.lang === 'fr' && !isFrench(text)) no.push(`${client.name} writes in French`)
  if (client.lang === 'en' && isFrench(text)) no.push(`${client.name} writes in English`)
  return no
}
/** The same time on a 12-hour clock, so 15:00 and 3:00 match. */
const at12 = (h: number, m: number) => (h % 12) * 60 + m

/**
 * YOUR PIECE. How many minutes of the gap are booked again?
 * Add up the booked visits on the gap's chair that sit inside the gap. Held visits don't count: nobody has said yes yet.
 * Return the number. Until you do, it returns null and the page simply leaves the line out. Check it with: npm run test:mine
 */
export function minutesFilled(gap: { chair: string; start: number; end: number }, visits: Visit[]): number | null {
  void gap; void visits
  return null
}

