/** Needs this project's own database: docker compose up -d. Run with: npm run test:db */
import { afterAll, beforeAll, expect, it } from 'vitest'
import { chooseStep } from './agent'
import { approve, cancel, reply, silence } from './events'
import { db } from './db'
import { change, createDay, loadWorld, openGap } from './store'
import { quickReplies, quickText, type QuickReply } from './replies'
import { recordedStep } from './recorded'
import { FIRST_CANCEL } from './salon'
import { backupStep } from './backup'
import { runTool } from './tools'
import type { World } from './rules'

let day: string
beforeAll(async () => { day = await createDay() })
afterAll(async () => { await db()`delete from days where id = ${day}`; await db().end() })

const insert = (starts: number, ends: number, state = 'booked', client: string | null = null) =>
  db()`insert into visits (day_id, chair, starts, ends, name, service, state, stage, client_id, expires) values (${day}, 'jun', ${starts}, ${ends}, 'Test', 'cut', ${state}, 'done', ${client}, 999)`

it('the database refuses a double booking, even without our code', async () => {
  await insert(900, 960)
  await expect(insert(930, 990)).rejects.toThrow(/no_double_booking/)
  await expect(insert(930, 990, 'held')).rejects.toThrow(/no_double_booking/)
  await insert(960, 1020) // back to back is fine
  await insert(900, 960, 'ended') // and so is an ended one
  await db()`delete from visits where day_id = ${day} and name = 'Test'`
})
it('the database refuses to hold a time for someone who said stop', () => expect(insert(900, 960, 'held', 'samir')).rejects.toThrow(/no more messages/))
it('two people taking the same time at the same moment: one gets it', async () => {
  const both = await Promise.allSettled([insert(900, 960), insert(915, 975)])
  expect(both.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  await db()`delete from visits where day_id = ${day} and name = 'Test'`
})
it('a whole gap survives the trip to the database and back', async () => {
  await openGap(day, FIRST_CANCEL, cancel)
  const step = (w: World) => runTool(w, backupStep(w), 'rules')
  const turn = async () => { let w = (await loadWorld(day))!; while (w.gap!.state === 'working') w = await change(day, step); return w }
  await turn()
  await change(day, (x) => approve(x))
  await change(day, (x) => reply(x, 'genevieve', 'Oui'))
  const w = await turn()
  expect(w.gap!.state).toBe('closed')
  expect(w.visits.find((v) => v.clientId === 'genevieve')).toMatchObject({ state: 'booked', start: 630, chair: 'mira' })
  expect(w.log.map((l) => l.tool).filter(Boolean)).toEqual(['hold_slot', 'draft_offer', 'wait', 'book', 'close_gap'])
})
it('a second tab cannot repeat a step', async () => {
  const w = (await loadWorld(day))!
  const same = await change(day, () => { throw new Error('must not run') }, w.log.length - 1)
  expect(same.log).toHaveLength(w.log.length)
})

// The log is the question. If the database hands it back even slightly changed, the recorded answer is not found and a visitor waits for the live AI.
it.each([...Object.keys(quickReplies) as QuickReply[], 'silence'] as const)('every step after "%s" is still found in the recordings', async (kind) => {
  const id = await createDay()
  const ask = async (question: string) => {
    const call = recordedStep(question)
    if (!call) throw new Error(`not recorded: ...${question.slice(-500)}`)
    return { call, recorded: true }
  }
  const turn = async () => { let w = (await loadWorld(id))!; while (w.gap!.state === 'working') w = await change(id, await chooseStep(w, ask), w.log.length); return w }
  try {
    await openGap(id, FIRST_CANCEL, cancel)
    await turn()
    await change(id, (w) => approve(w))
    await change(id, (w) => kind === 'silence' ? silence(w) : reply(w, 'genevieve', quickText(kind, { lang: 'fr' })))
    expect((await turn()).gap!.state).not.toBe('working')
  } finally { await db()`delete from days where id = ${id}` }
})
