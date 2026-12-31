'use client'

import { animate, stagger } from 'animejs'
import { memo, useEffect, useRef } from 'react'
import type { Visit } from '@/lib/rules'
import { mass, MID, shade, strand, STRANDS, sway, thickness, toneOf } from '@/lib/hair'
import { OPENS } from '@/lib/salon'

export type Mode = 'still' | 'grow' | 'fall' | 'held'

/** A visit, drawn as a length of hair. Time runs down, so a longer visit is simply a longer length. */
export const Length = memo(function Length({ visit, mode, seed }: { visit: Pick<Visit, 'name' | 'start' | 'end'>; mode: Mode; seed: number }) {
  const g = useRef<SVGGElement>(null)
  useEffect(() => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const paths = g.current!.querySelectorAll('.strand'), body = g.current!.querySelectorAll('.mass')
    if (mode === 'still' || mode === 'held') return
    if (calm) { if (mode === 'fall') g.current!.style.opacity = '0'; return }
    const run = mode === 'grow'
      ? animate(paths, { strokeDashoffset: [1, 0], duration: 1100, delay: stagger(26, { from: 'center' }), ease: 'out(3)' })
      : animate(paths, {
        translateY: () => 150 + Math.random() * 190, translateX: () => (Math.random() - 0.5) * 60, opacity: { to: 0, duration: 900, delay: 350 },
        duration: 1250, delay: stagger(16, { from: 'random' }), ease: 'in(2)',
      })
    const back = animate(body, mode === 'grow' ? { opacity: [0, 1], duration: 700, delay: 750, ease: 'out(2)' } : { opacity: 0, duration: 180, ease: 'out(2)' })
    return () => { run.revert(); back.revert() }
  }, [mode])
  const tone = toneOf(visit.name)
  return (
    <g ref={g} opacity={mode === 'held' ? 0.28 : 1}>
      <path className="mass" d={mass(visit.start, visit.end, seed, 38)} fill={tone[0]} />
      {Array.from({ length: STRANDS }, (_, i) => (
        <path key={i} className="strand" d={strand(i, visit.start, visit.end, seed, 38)} pathLength={1} fill="none" stroke={shade(i, tone)}
          strokeWidth={thickness(i)} strokeLinecap="round" strokeDasharray={mode === 'grow' ? '1 1' : undefined} />
      ))}
    </g>
  )
})

/** A short pause between two visits: the hair is tied, not cut. */
export function Tie({ from, to, tone, seed }: { from: number; to: number; tone: string; seed: number }) {
  return <g>{[2, 9, 14, 20, 27].map((i) => <path key={i} d={strand(i, from - 5, to + 5, seed, 7, 0.15)} fill="none" stroke={toneOf(tone)[0]} strokeWidth={3} strokeLinecap="round" />)}</g>
}

/** Two salon clips keep the time for one person. */
export function Clips({ from, to, seed }: { from: number; to: number; seed: number }) {
  const g = useRef<SVGGElement>(null)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const run = animate(g.current!.children, { translateX: [-46, 0], opacity: [0, 1], duration: 420, delay: stagger(70), ease: 'out(4)' })
    return () => { run.revert() }
  }, [])
  return (
    <g ref={g}>
      {[from - OPENS + 3, to - OPENS - 3].map((t) => {
        const x = MID + sway(t, seed)
        return (
          <g key={t}>
            <rect x={x - 40} y={t - 3.4} width={80} height={6.8} rx={3.4} className="fill-jar" />
            <circle cx={x + 33} cy={t} r={1.5} className="fill-ground" />
          </g>
        )
      })}
    </g>
  )
}
