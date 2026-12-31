/** Between the plain world the agent works on and Postgres. The rules run in code first; the database checks the two that matter most again. */
import postgres from 'postgres'
import { db } from './db.ts'
import { newDay, NotAllowed } from './events.ts'
import type { Gap, Line, Visit, World } from './rules.ts'
import { waitingList } from './salon.ts'

type Sql = postgres.Sql | postgres.TransactionSql

export async function createDay(): Promise<string> {
  const world = newDay()
  return db().begin(async (sql) => {
    await sql`delete from days where created_at < now() - interval '3 days'`
    await sql`delete from ai_answers where created_at < now() - interval '14 days'`
    const [day] = await sql<{ id: string }[]>`insert into days (clock) values (${world.clock}) returning id`
    await sql`insert into visits ${sql(world.visits.map((v) => ({ day_id: day.id, ...columns(v) })))}`
    await sql`insert into stops ${sql(world.stops.map((client_id) => ({ day_id: day.id, client_id })))}`
    return day.id
  })
}

const columns = (v: Visit) => ({
  chair: v.chair, starts: v.start, ends: v.end, name: v.name, service: v.service, state: v.state, client_id: v.clientId, gap_id: v.run, round: v.round,
  stage: v.stage, drafts: v.drafts, body: v.text, why: v.why, expires: v.expires, reply: v.reply, ended: v.ended,
})

export async function loadWorld(dayId: string, sql: Sql = db()): Promise<World | null> {
  const [day] = await sql<{ clock: number }[]>`select clock from days where id = ${dayId}`
  if (!day) return null
  const visits = await sql<Visit[]>`select id, chair, starts "start", ends "end", name, service, state, client_id "clientId", gap_id "run", round, stage, drafts, body "text", why, expires, reply, ended
    from visits where day_id = ${dayId} order by id`
  const stops = await sql<{ id: string }[]>`select client_id id from stops where day_id = ${dayId} order by client_id`
  const [gap] = await sql<Gap[]>`select id, chair, starts "start", ends "end", name, service, state, message from gaps where day_id = ${dayId} order by id desc limit 1`
  const log = gap ? await sql<Line[]>`select by, clock, tool, args, why, result, ok, recorded from log where gap_id = ${gap.id} order by n` : []
  return { clock: day.clock, list: waitingList, visits: [...visits], stops: stops.map((s) => s.id), gap: gap ?? null, log: [...log] }
}

/** Saves only what changed. The tool's arguments go in as text, because sql.json() would rearrange them (see 001_schema.sql). Ends come before new holds, so a freed time can be taken in the same step. */
async function save(sql: Sql, dayId: string, before: World, after: World) {
  const g = after.gap
  if (after.clock !== before.clock) await sql`update days set clock = ${after.clock} where id = ${dayId}`
  if (g) await sql`update gaps set state = ${g.state}, message = ${g.message} where id = ${g.id}`
  const old = new Map(before.visits.map((v) => [v.id, JSON.stringify(v)]))
  const changed = after.visits.filter((v) => v.id && old.get(v.id) !== JSON.stringify(v))
  for (const v of changed.sort((a, b) => Number(b.state === 'ended') - Number(a.state === 'ended'))) await sql`update visits set ${sql(columns(v))} where id = ${v.id} and day_id = ${dayId}`
  for (const id of after.stops.filter((s) => !before.stops.includes(s))) await sql`insert into stops (day_id, client_id) values (${dayId}, ${id})`
  for (const v of after.visits.filter((x) => !x.id)) await sql`insert into visits ${sql({ day_id: dayId, ...columns(v) })}`
  const from = before.gap?.id === g?.id ? before.log.length : 0
  for (const [i, l] of after.log.slice(from).entries()) {
    await sql`insert into log (gap_id, n, by, clock, tool, args, why, result, ok, recorded)
      values (${g!.id}, ${from + i}, ${l.by}, ${l.clock}, ${l.tool}, ${JSON.stringify(l.args)}::text::json, ${l.why}, ${l.result}, ${l.ok}, ${l.recorded})`
  }
}

/** Locks the day, checks nobody moved it since we looked, makes one change and saves it. All of it happens, or none of it. */
export async function change(dayId: string, make: (world: World, sql: postgres.TransactionSql) => World | Promise<World>, seen?: number) {
  try {
    return await db().begin(async (sql) => {
      await sql`select 1 from days where id = ${dayId} for update`
      const before = await loadWorld(dayId, sql)
      if (!before) throw new NotAllowed('Start the demo again.')
      if (seen !== undefined && before.log.length !== seen) return before // another tab got here first
      await save(sql, dayId, before, await make(before, sql))
      return (await loadWorld(dayId, sql))!
    })
  } catch (error) {
    if (error instanceof postgres.PostgresError && error.constraint_name === 'no_double_booking') throw new NotAllowed('That time has just been taken.')
    if (error instanceof postgres.PostgresError && error.constraint_name === 'stop_is_obeyed') throw new NotAllowed('This client asked for no more messages.')
    throw error
  }
}

export async function openGap(dayId: string, world: { chair: string; start: number }, cancel: (w: World, v: { chair: string; start: number }, id: number) => World) {
  return change(dayId, async (now, sql) => {
    const next = cancel(now, world, 0), g = next.gap!
    const [{ id }] = await sql<{ id: number }[]>`insert into gaps (day_id, chair, starts, ends, name, service, state) values (${dayId}, ${g.chair}, ${g.start}, ${g.end}, ${g.name}, ${g.service}, 'working') returning id`
    return { ...next, gap: { ...g, id } }
  })
}
