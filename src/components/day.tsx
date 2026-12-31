'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { live, type Visit, type World } from '@/lib/rules'
import { FIRST_CANCEL, salon } from '@/lib/salon'
import { Book } from './book'
import { Panel } from './panel'
import { Poster } from './poster'
import { Steps } from './steps'
import { WaitingList } from './waiting-list'

/** Recorded steps come back at once. This keeps them slow enough to follow. */
const PACE = 1100

async function send(body: Record<string, unknown>): Promise<World> {
  const response = await fetch('/api/day', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
  const answer = await response?.json().catch(() => null)
  if (!response?.ok) throw new Error(answer?.error ?? 'The salon can’t be reached. Check your connection and try again.')
  return answer
}

export function Day({ first, started, children }: { first: World; started: boolean; children: React.ReactNode }) {
  const [world, setWorld] = useState(first), [open, setOpen] = useState(started)
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null)
  const [growing, setGrowing] = useState<Set<number>>(new Set()), [falling, setFalling] = useState<Visit[]>([])
  const now = useRef(first), panel = useRef<HTMLDivElement>(null)

  /** Works out what moved, so the hair can show it: a new booking grows, a cancellation falls. */
  const show = useCallback((next: World, fresh = false) => {
    const before = new Map(now.current.visits.map((v) => [v.id, v]))
    if (!fresh) {
      setGrowing(new Set(next.visits.filter((v) => v.state === 'booked' && before.has(v.id) && before.get(v.id)!.state === 'held').map((v) => v.id)))
      const cut = next.visits.filter((v) => v.ended === 'cancelled' && before.has(v.id) && live(before.get(v.id)!))
      if (cut.length) setFalling(cut)
    }
    now.current = next
    setWorld(next)
  }, [])

  const act = useCallback(async (body: Record<string, unknown>) => {
    setBusy(true); setError(null)
    try {
      if (body.do === 'start') {
        setFalling([]); setGrowing(new Set())
        show(await send(body), true); setOpen(true); scrollTo(0, 0)
        show(await send({ do: 'cancel', ...FIRST_CANCEL }))
      } else show(await send(body))
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }, [show])

  // The agent's loop, seen from the browser: one request per step until it waits or finishes.
  const working = open && world.gap?.state === 'working', seen = world.log.length
  useEffect(() => {
    if (!working || error) return
    let off = false
    const pace = new Promise((done) => setTimeout(done, PACE))
    send({ do: 'step', seen }).then(async (next) => { await pace; if (!off) show(next) }).catch((e: Error) => { if (!off) setError(e.message) })
    return () => { off = true }
  }, [working, seen, error, show])

  // On a phone the question sits below the day, so bring it into view when it is a person's turn.
  const state = world.gap?.state
  useEffect(() => {
    if (!open || !state || state === 'working' || matchMedia('(min-width: 1024px)').matches) return
    panel.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [open, state, seen])

  const failed = error && (
    <div role="alert" className="mt-5 font-bold">
      <p>{error}</p>
      <button type="button" className="btn btn-quiet mt-2" onClick={() => (error.startsWith('Start') ? act({ do: 'start' }) : setError(null))}>{error.startsWith('Start') ? 'Start again' : 'Try again'}</button>
    </div>
  )

  if (!open || !world.gap) return (
    <main>
      <Poster cutting={busy}>
        <p className="text-2xl leading-tight font-bold text-balance md:text-[max(1.1rem,2.15vw)]">Mira’s chair is empty from 10:30 to 1:00.</p>
        <p className="text-2xl leading-tight md:text-[max(1.1rem,2.15vw)]">Nine people are waiting. Who fits?</p>
        <button type="button" className="btn btn-main mt-5 min-h-14 w-full text-xl md:mt-[1.6vw] md:w-auto md:px-[2.2vw] md:py-[1vw] md:text-[max(1.1rem,1.7vw)]" disabled={busy} onClick={() => act({ do: 'start' })}>{busy ? 'Opening the salon' : 'Find someone for 10:30'}</button>
        <p className="mt-3 font-bold md:text-[max(0.95rem,1.2vw)] md:whitespace-nowrap">This is a demo business I created. The system is real. Try it.</p>
        {failed}
      </Poster>
      <p className="absolute top-4 right-[3vw] hidden font-display text-[2.4vw] leading-none md:block">{salon.name}</p>
      <WaitingList world={world} />
      {children}
    </main>
  )

  return (
    <main>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_27rem] xl:grid-cols-[minmax(0,1fr)_29rem]">
        <div className="px-4 pt-4 pb-10 sm:px-8 lg:pl-12">
          <h1 className="mb-6 font-display text-2xl leading-none">{salon.name}</h1>
          <Book world={world} growing={growing} falling={falling} onCancel={state === 'closed' && !busy ? (v) => act({ do: 'cancel', chair: v.chair, start: v.start }) : undefined} />
        </div>
        <div ref={panel} className="bg-pink px-4 pt-8 pb-12 sm:px-8 lg:min-h-svh lg:px-10">
          <Panel world={world} busy={busy} act={act} />
          {failed && <div className="text-cut">{failed}</div>}
          {world.log.length > 0 && (
            <section className="mt-10">
              <h2 className="mb-4 font-display text-2xl">What the agent did, and why</h2>
              <Steps world={world} />
              {world.log.some((l) => l.recorded) && <p className="mt-6 text-base text-pretty text-soft">The AI chose the steps on this path before launch, and they are replayed here. When you write your own answer, the AI chooses live, or fixed rules do if it is away.</p>}
            </section>
          )}
        </div>
      </div>
      <WaitingList world={world} />
      {children}
    </main>
  )
}
