import { cookies, headers } from 'next/headers'
import { z } from 'zod'
import { chooseStep } from '@/lib/agent'
import { askOnce } from '@/lib/ask'
import { approve, bookByHand, cancel, NotAllowed, reply, silence, skip } from '@/lib/events'
import { change, createDay, loadWorld, openGap } from '@/lib/store'

export const maxDuration = 60
const COOKIE = 'salon_day'
const client = z.string().max(40)

const request = z.discriminatedUnion('do', [
  z.object({ do: z.literal('start') }),
  z.object({ do: z.literal('step'), seen: z.number().int() }),
  z.object({ do: z.literal('cancel'), chair: z.string().max(20), start: z.number().int() }),
  z.object({ do: z.literal('approve'), edits: z.record(client, z.string().max(500)) }),
  z.object({ do: z.literal('reply'), client, text: z.string().trim().min(1).max(300) }),
  z.object({ do: z.literal('silence') }),
  z.object({ do: z.literal('skip'), client }),
  z.object({ do: z.literal('book'), client }),
])

// Kept in memory: fine for one server. With several, move it to Postgres.
const starts = new Map<string, number[]>()
async function tooMany() {
  const who = (await headers()).get('x-forwarded-for')?.split(',')[0].trim() ?? 'local'
  const recent = (starts.get(who) ?? []).filter((t) => t > Date.now() - 3_600_000)
  if (starts.size > 5000) starts.clear()
  starts.set(who, [...recent, Date.now()])
  return recent.length >= 30
}

const fail = (error: string, status = 400) => Response.json({ error }, { status })

/** Every button and every agent step comes through here. The answer is always the whole day as it now stands. */
export async function POST(req: Request) {
  const input = request.safeParse(await req.json().catch(() => null))
  if (!input.success) return fail('That can’t be sent. Keep a message under 300 characters.')
  const a = input.data, jar = await cookies()
  try {
    if (a.do === 'start') {
      if (await tooMany()) return fail('You have started this a lot. Try again in an hour.', 429)
      const id = await createDay()
      jar.set(COOKIE, id, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 259_200 })
      return Response.json(await loadWorld(id))
    }
    const day = jar.get(COOKIE)?.value
    if (!day || !/^[0-9a-f-]{36}$/.test(day)) return fail('Start the demo again.', 404)
    if (a.do === 'step') {
      const world = await loadWorld(day)
      if (!world) return fail('Start the demo again.', 404)
      if (world.gap?.state !== 'working' || world.log.length !== a.seen) return Response.json(world)
      // The AI thinks outside the lock, so a slow answer never blocks the day. `seen` throws the step away if the day moved on.
      const step = await chooseStep(world, askOnce)
      return Response.json(await change(day, step, a.seen))
    }
    if (a.do === 'cancel') return Response.json(await openGap(day, a, cancel))
    return Response.json(await change(day, (w) => {
      switch (a.do) {
        case 'approve': return approve(w, a.edits)
        case 'reply': return reply(w, a.client, a.text)
        case 'silence': return silence(w)
        case 'skip': return skip(w, a.client)
        case 'book': return bookByHand(w, a.client)
      }
    }))
  } catch (error) {
    if (error instanceof NotAllowed) return fail(error.message, 409)
    console.error('request failed', a.do, error)
    return fail('Something broke on our side. Try again.', 500)
  }
}
