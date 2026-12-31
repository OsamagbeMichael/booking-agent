import { AiError, askAi, callSchema, fingerprint } from './ai.ts'
import type { Asked } from './agent.ts'
import { db } from './db.ts'
import { recordedStep } from './recorded.ts'

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(new Date())
const dailyLimit = () => Number(process.env.AI_DAILY_LIMIT) || 40

/** A recorded step first, then one we saved earlier, and only then the live AI, up to the daily limit. */
export async function askOnce(question: string): Promise<Asked> {
  const recorded = recordedStep(question)
  if (recorded) return { call: recorded, recorded: true }

  const key = [process.env.AI_RUNNER, process.env.AI_MODEL, fingerprint(question)].join(':')
  const [saved] = await db()<{ answer: unknown }[]>`select answer from ai_answers where key = ${key}`
  const known = callSchema.safeParse(saved?.answer)
  if (known.success) return { call: known.data, recorded: false }

  if (!process.env.AI_RUNNER) throw new AiError('No AI is set up')
  // One statement, so two visitors at the same moment can't both take the last call.
  const [allowed] = await db()`
    insert into ai_days (day, calls) values (${today()}, 1)
    on conflict (day) do update set calls = ai_days.calls + 1 where ai_days.calls < ${dailyLimit()}
    returning calls`
  if (!allowed) throw new AiError('The AI has reached its limit for today')

  const call = await askAi(question)
  await db()`insert into ai_answers (key, answer) values (${key}, ${JSON.stringify(call)}::text::json) on conflict do nothing`
  return { call, recorded: false }
}
