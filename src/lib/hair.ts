/** The shape of a lock of hair, as numbers. Used by the page and by the share picture. */
import { CLOSES, OPENS } from './salon'

export const TALL = CLOSES - OPENS
export const STRANDS = 30, MID = 50

/** Eight loud dyes, dark and light for each strand. None is close to the tomato behind them. A person keeps theirs all day. */
const tones = [['#1c0d14', '#4a2734'], ['#3a1a63', '#7044b0'], ['#5c0a22', '#a82049'], ['#e9c9a8', '#fff3ea'], ['#ff8fbd', '#ffd6e5'], ['#e8a317', '#ffd15c'], ['#161a45', '#3b46a0'], ['#3f1710', '#8a3a1e']]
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
