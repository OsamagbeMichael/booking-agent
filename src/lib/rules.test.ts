import { describe, expect, it } from 'vitest'
import { approve, cancel, newDay, reply, silence, skip } from './events'
import { draftProblems, freeTimes, isFrench, saysNo, saysStop, saysYes, whyNot, type World } from './rules'
import { at, FIRST_CANCEL } from './salon'
import { runTool } from './tools'

const open = () => cancel(newDay(), FIRST_CANCEL, 1)
const why = 'a test'
const call = (w: World, tool: string, args: object) => runTool(w, { tool, args: { why, ...args } }, 'ai')
const last = (w: World) => w.log.at(-1)!
const FR = "Bonjour Geneviève, Mira a une place libre à 10 h 30 aujourd'hui pour votre couleur complète et coupe, 195 $. Est-ce que ça vous convient?"
const EN = 'Hi Noor, Mira has a free chair at 10:30 for your root colour, $115. Would you like it?'
const held = () => call(open(), 'hold_slot', { client: 'genevieve', chair: 'mira', start: '10:30' })
const drafted = () => call(call(held(), 'draft_offer', { client: 'genevieve', text: FR }), 'wait', { message: 'Ready' })
const sent = () => approve(drafted())

describe('the book', () => {
  it('starts with no double booking', () => {
    const w = newDay()
    for (const a of w.visits) for (const b of w.visits) if (a !== b && a.chair === b.chair) expect(a.start >= b.end || b.start >= a.end).toBe(true)
  })
  it('opens a 150-minute gap', () => expect(freeTimes(open().visits, 'mira', at(10, 30), at(13))).toEqual([{ start: 630, end: 780 }]))
})

describe('who fits', () => {
  const no = (id: string, chair: string, start: number) => whyNot(open(), id, chair, start).join('; ')
  it('takes a good fit', () => expect(no('genevieve', 'mira', at(10, 30))).toBe(''))
  it.each([
    ['amara', 'mira', at(10, 30), /doesn't do curls/], ['beatrix', 'mira', at(10, 30), /can only do 16:00/], ['tomasz', 'mira', at(10, 30), /inside the gap/],
    ['hana', 'mira', at(10, 30), /needs until 10:32/], ['samir', 'mira', at(10, 30), /no more messages/], ['noor', 'mira', at(11), /only do 9:30 to 12:15/],
    ['noor', 'mira', at(10, 35), /quarter hour/], ['nobody', 'mira', at(10, 30), /nobody called/], ['genevieve', 'jun', at(15), /inside the gap/], ['tomasz', 'jun', at(15), /only wants Mira/],
  ])('refuses %s on %s', (id, chair, start, reason) => expect(no(id, chair, start)).toMatch(reason))
})

describe('the tools', () => {
  it('a refusal changes nothing but the log', () => {
    const before = open(), after = call(before, 'hold_slot', { client: 'amara', chair: 'mira', start: '10:30' })
    expect(last(after)).toMatchObject({ ok: false }); expect(after.visits).toEqual(before.visits)
  })
  it('refuses tools and arguments that do not exist', () => {
    expect(last(call(open(), 'give_refund', {})).result).toMatch(/no tool called/)
    expect(last(call(open(), 'hold_slot', { client: 'noor', chair: 'roof', start: 'noon' })).ok).toBe(false)
  })
  it('keeps two people off one chair', () => expect(last(call(held(), 'hold_slot', { client: 'noor', chair: 'mira', start: '10:30' })).result).toMatch(/has Geneviève/))
  it('will not book before a yes', () => {
    for (const w of [held(), drafted(), sent()]) expect(last(call({ ...w, gap: { ...w.gap!, state: 'working' } }, 'book', { client: 'genevieve' })).result).toMatch(/hasn't said yes/)
  })
  it('will not book a no', () => expect(last(call(reply(sent(), 'genevieve', 'Non merci'), 'book', { client: 'genevieve' })).result).toMatch(/said no/))
  it('books after a yes', () => {
    const w = call(reply(sent(), 'genevieve', 'Oui'), 'book', { client: 'genevieve' })
    expect(w.visits.at(-1)).toMatchObject({ state: 'booked', chair: 'mira', start: 630 }); expect(last(w).result).toMatch(/free in the gap: nothing/)
  })
  it('will not close while a time is held', () => expect(last(call(held(), 'close_gap', { message: 'done' })).ok).toBe(false))
  it('leaves people who said stop out of the search', () => {
    const { result } = last(call(open(), 'search_waiting_list', { max_minutes: 150 }))
    expect(result).not.toMatch(/Samir/); expect(result).toMatch(/1 left out/)
  })
})

describe('one offer per person per gap', () => {
  it('none after a no', () => {
    const w = call(reply(sent(), 'genevieve', 'Non merci'), 'let_go', { client: 'genevieve' })
    expect(last(call(w, 'hold_slot', { client: 'genevieve', chair: 'mira', start: '10:30' })).result).toMatch(/one offer/)
  })
  it('none after the owner says no, or after silence', () => {
    for (const w of [skip(drafted(), 'genevieve'), silence(sent())]) expect(whyNot(w, 'genevieve', 'mira', at(10, 30)).join()).toMatch(/one offer/)
  })
  it('one more if they ask for another time, and the old time is free again', () => {
    const w = call(reply(sent(), 'genevieve', 'Plutôt à 15 h?'), 'hold_slot', { client: 'genevieve', chair: 'jun', start: '15:00' })
    expect(last(w).ok).toBe(true); expect(last(w).result).toMatch(/10:30-13:00/)
    const again = call(w, 'hold_slot', { client: 'genevieve', chair: 'jun', start: '15:15' })
    expect(last(again).ok).toBe(false)
  })
})

describe('time and stop', () => {
  it('a hold runs out and frees the chair', () => {
    const w = silence(sent())
    expect(w.clock).toBe(at(9, 18)); expect(freeTimes(w.visits, 'mira', 630, 780)).toHaveLength(1)
  })
  it('a plain stop ends it before any AI', () => {
    const w = reply(sent(), 'genevieve', 'ARRET')
    expect(w.stops).toContain('genevieve'); expect(w.visits.at(-1)).toMatchObject({ state: 'ended', ended: 'stopped' })
  })
  it('nothing counts as sent before the owner approves', () => expect(drafted().visits.at(-1)!.stage).toBe('draft'))
  it.each(['stop', 'STOP please', 'Arrêtez svp', 'leave me alone!!', 'Laissez-moi tranquille', 'ne m’écrivez plus'])('hears a stop: %s', (t) => expect(saysStop(t)).toBe(true))
  it.each(['can you stop by at 3?', 'yes', 'non merci'])('is not a stop: %s', (t) => expect(saysStop(t)).toBe(false))
  it('reads only plain answers', () => {
    expect(saysYes('Oui, merci!')).toBe(true); expect(saysYes('yes but at 3')).toBe(false)
    expect(saysNo('Non merci')).toBe(true); expect(saysNo('no problem, see you then')).toBe(false)
  })
})

describe('what a message may say', () => {
  const w = held(), g = w.visits.at(-1)!, gen = w.list.find((c) => c.id === 'genevieve')!, noor = w.list.find((c) => c.id === 'noor')!
  const n = { ...g, clientId: 'noor', service: 'roots' as const, end: 720 }
  it('lets good ones through', () => { expect(draftProblems(FR, g, gen)).toEqual([]); expect(draftProblems(EN, n, noor)).toEqual([]) })
  it.each([
    [EN.replace('115', '90'), /only price/], [EN.replace('10:30', '11:00'), /only times/], [EN.replace('Mira', 'we'), /name the stylist/], [`${EN} It's free of charge.`, /no discounts/],
    [`${EN} 20% off.`, /no discounts/], [`${EN} https://x.co`, /no links/], [FR, /writes in English/],
  ])('refuses: %s', (text, reason) => expect(draftProblems(text, n, noor).join('; ')).toMatch(reason))
  it('refuses English to a French client', () => expect(draftProblems(EN, n, { ...noor, lang: 'fr' }).join()).toMatch(/French/))
  it('tells French from English', () => { expect(isFrench(FR)).toBe(true); expect(isFrench(EN)).toBe(false) })
})
