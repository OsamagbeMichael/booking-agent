'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { live, type Visit, type World } from '@/lib/rules'
import { FIRST_CANCEL, salon } from '@/lib/salon'
import { Book } from './book'
import { Panel } from './panel'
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
        show(await send(body), true); setOpen(true)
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

  return (
    <main className="wrap pt-5 pb-10 sm:pt-8">
      <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_25rem] xl:grid-cols-[minmax(0,1fr)_27rem]">
        <div className={open ? 'order-1' : 'order-2 lg:order-1'}>
          <Book world={world} growing={growing} falling={falling} onCancel={open && state === 'closed' && !busy ? (v) => act({ do: 'cancel', chair: v.chair, start: v.start }) : undefined} />
        </div>
        <div ref={panel} className={`scroll-mt-4 ${open ? 'order-2' : 'order-1 lg:order-2'}`}>
          {open && world.gap ? <Panel world={world} busy={busy} act={act} /> : (
            <div className="lg:pt-6">
              <h1 className="text-5xl leading-[1.02] font-bold tracking-[-0.02em] text-balance sm:text-6xl">A client cancels. Who gets the chair?</h1>
              <p className="mt-5 text-xl text-pretty">You are {salon.owner}, and your hands are in someone’s hair. An AI agent finds who could come instead, tells you why, and asks you once.</p>
              <p className="mt-3 text-pretty text-soft">This is a demo business I created. The system is real. Try it.</p>
              <button type="button" className="btn btn-main mt-6 min-h-14 w-full text-xl" disabled={busy} onClick={() => act({ do: 'start' })}>{busy ? 'Opening the salon' : 'Cancel Nadia’s 10:30'}</button>
            </div>
          )}
          {error && (
            <div role="alert" className="mt-5 text-cut">
              <p className="font-semibold">{error}</p>
              <button type="button" className="btn btn-quiet mt-2 text-ink" onClick={() => (error.startsWith('Start') ? act({ do: 'start' }) : setError(null))}>{error.startsWith('Start') ? 'Start again' : 'Try again'}</button>
            </div>
          )}
          {open && world.log.length > 0 && (
            <section className="mt-8 border-t border-ink/25 pt-5">
              <h2 className="mb-3 text-xl font-bold">What the agent did, and why</h2>
              <Steps world={world} />
              {world.log.some((l) => l.recorded) && <p className="mt-4 text-base text-pretty text-soft">The AI chose the steps on this path before launch, and they are replayed here. When you write your own answer, the AI chooses live, or fixed rules do if it is away.</p>}
            </section>
          )}
        </div>
      </div>
      <WaitingList world={world} />
      {children}
    </main>
  )
}
