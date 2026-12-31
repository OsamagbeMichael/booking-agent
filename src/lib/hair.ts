/** The shape of a lock of hair, as numbers. Used by the page and by the share picture. */
import { CLOSES, OPENS } from './salon'

export const TALL = CLOSES - OPENS
export const STRANDS = 30, MID = 50

/** Eight natural hair tones, light to dark for each strand. A person keeps theirs all day. */
const tones = [['#2a1c19', '#4a322b'], ['#59301f', '#80492f'], ['#8a4526', '#b0653a'], ['#b8612b', '#dc8a4a'], ['#b9822f', '#dcae5c'], ['#7d818b', '#b4b8c0'], ['#1f1d26', '#3d3a49'], ['#6f4a2c', '#9b7048']]
export const toneOf = (name: string) => tones[[...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) % tones.length]

/** The same curve for the whole lock, so neighbouring visits join up. */
export const sway = (t: number, seed: number) => 6 * Math.sin(t / 74 + seed) + 3 * Math.sin(t / 31 + seed * 2)
const f = (n: number) => n.toFixed(1)

/** Where one strand runs, from side -1 (left edge) to 1 (right edge). Neighbours wave together, which is what makes it hair and not wire. */
function curve(side: number, from: number, to: number, seed: number, width: number, loose = 1) {
  const points: string[] = [], a = from - OPENS + 1.6, b = to - OPENS - 1.6, n = Math.max(4, Math.round((b - a) / 6))
  for (let k = 0; k <= n; k++) {
    const t = a + ((b - a) * k) / n, edge = Math.min(t - a, b - t)
    const gather = 0.84 + 0.16 * Math.min(1, edge / 12)
    const wave = loose * (5 * Math.sin(t / 19 + side * 1.5 + seed) + 2.2 * Math.sin(t / 9 + side * 4 + seed * 3))
    points.push(`${f(MID + sway(t, seed) + side * width * gather + wave * Math.min(1, edge / 9 + 0.35))} ${f(t)}`)
  }
  return points
}
export const strand = (i: number, from: number, to: number, seed: number, width: number, loose = 1) => `M${curve((i / (STRANDS - 1) - 0.5) * 2, from, to, seed, width, loose).join('L')}`
/** The mass of hair behind the strands. */
export const mass = (from: number, to: number, seed: number, width: number) => `M${[...curve(-1, from, to, seed, width), ...curve(1, from, to, seed, width).reverse()].join('L')}Z`

/** The colour of strand number i: highlights, shadows and the tones between. */
export const shade = (i: number, [dark, light]: string[]) => (i * 7) % 5 < 2 ? light : (i * 7) % 5 === 2 ? `color-mix(in oklab, ${dark}, black 28%)` : `color-mix(in oklab, ${dark}, ${light} 45%)`
export const thickness = (i: number) => ((i * 7) % 5 < 2 ? 1.3 : 2)
