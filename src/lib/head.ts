/** The poster's head of hair, as numbers: four thick locks fall from one crown and part as they drop. The third has been cut. */
const LOCKS = 4, STRANDS = 26, STEPS = 34
/** Dark and light for each lock. The cut one is Nadia's gold. */
export const dyes = [['#1c0d14', '#4a2734'], ['#8f2f0d', '#d9641f'], ['#e8a317', '#ffd15c'], ['#3a1a63', '#7044b0']] as const
export const CUT = 2

export type Shape = { x: number; top: number; tall: number; half: number; spread: number; cutAt: number }
/** Wide screens: the hair hangs through the end of both words. Phones: it hangs down the right side of four short lines. */
export const wide: Shape = { x: 995, top: 52, tall: 900, half: 262, spread: 150, cutAt: 0.565 }
export const tall: Shape = { x: 252, top: 20, tall: 640, half: 98, spread: 40, cutAt: 0.6 }

/** Always the same "random" numbers, so the server and the browser draw the same hair. */
const noise = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x) }

/** Where a strand is: u runs from -1 (left edge) to 1 (right edge), t from 0 (crown) to 1 (ends). */
function at(s: Shape, u: number, t: number) {
  const width = s.half * Math.sqrt(Math.min(1, t / 0.34)) * (1 - 0.08 * Math.max(0, t - 0.4))
  const lock = Math.min(LOCKS - 1, Math.floor((u + 1) * 2)), k = s.half / 262
  const x = s.x + u * width + Math.max(0, t - 0.5) * s.spread * (lock - 1.5) + k * (Math.sin(t * 11 + u * 1.6) * 22 * Math.min(1, t * 2.2) + Math.sin(t * 23 + u * 5) * 6 * t)
  return `${x.toFixed(1)} ${(s.top + t * s.tall).toFixed(1)}`
}
const points = (s: Shape, u: number, a: number, b: number) => Array.from({ length: STEPS + 1 }, (_, k) => at(s, u, a + ((b - a) * k) / STEPS))
const line = (s: Shape, u: number, a: number, b: number) => `M${points(s, u, a, b).join('L')}`

export type Drawn = { body: string; strands: { d: string; light: boolean }[] }
/** One lock: a solid shape with strands on top. */
export function lock(s: Shape, i: number, from = 0, to = i === CUT ? s.cutAt : 1.02): Drawn {
  const u = -1 + i * 0.5
  return {
    body: `M${[...points(s, u + 0.01, from, to), ...points(s, u + 0.49, from, to).reverse()].join('L')}Z`,
    strands: Array.from({ length: STRANDS }, (_, n) => ({
      d: line(s, u + 0.019 + (0.462 * n) / (STRANDS - 1), from, to - (i === CUT ? noise(n + i) * 0.012 : 0)), light: n % 3 === 0,
    })),
  }
}
/** The outline, a hair wider, so no thin line of colour shows where the letters pass in front. */
export const outline = (s: Shape, i: number) => { const u = -1 + i * 0.5; return `M${[...points(s, u - 0.004, 0, 1.02), ...points(s, u + 0.499, 0, 1.02).reverse()].join('L')}Z` }
/** The length that falls when the scissors close. */
export const fallen = (s: Shape) => lock(s, CUT, s.cutAt + 0.004, 0.97)
