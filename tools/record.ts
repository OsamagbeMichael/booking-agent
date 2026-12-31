/** Lets the AI play every branch in walk.ts once and saves its choices. Only asks what is missing. Run after changing the prompt, the tools or the salon: npm run record */
import { writeFileSync } from 'node:fs'
import { askAi, fingerprint } from '../src/lib/ai.ts'
import { runTurn } from '../src/lib/agent.ts'
import old from '../src/lib/recorded.json' with { type: 'json' }
import type { Call } from '../src/lib/tools.ts'
import type { World } from '../src/lib/rules.ts'
import { next, opening } from './walk.ts'

const known = old as Record<string, Call>, used: Record<string, Call> = {}, asking = new Map<string, Promise<Call>>()
const save = () => writeFileSync(new URL('../src/lib/recorded.json', import.meta.url), `${JSON.stringify(used, null, 1)}\n`)
let busy = 0, asked = 0
const queue: (() => void)[] = []
/** At most six questions at once, so this Mac stays usable. */
async function polite(question: string) {
  if (busy >= 6) await new Promise<void>((go) => queue.push(go))
  busy++; asked++
  try { return await askAi(question).catch(() => askAi(question)) } finally { busy--; queue.shift()?.() }
}
const ask = async (question: string) => {
  const key = fingerprint(question)
  if (!known[key] && !asking.has(key)) asking.set(key, polite(question))
  used[key] = known[key] ?? await asking.get(key)!
  return { call: used[key], recorded: true }
}
async function walk(world: World, path: string[]): Promise<void> {
  const done = await runTurn(world, ask)
  const lines = done.log.slice(done.log.findLastIndex((l) => l.by === 'event') + 1)
  console.log(`${path.join(' > ') || 'opening'}: ${lines.map((l) => `${l.ok ? '' : 'REFUSED '}${l.tool}${l.args.client ? `(${l.args.client})` : ''}${l.by === 'rules' ? '[RULES]' : ''}`).join(', ')} => ${done.gap!.state}`)
  await Promise.all(next(done, path).map((n) => walk(n.world, n.path)))
}
try { await walk(opening(), []) } finally { if (Object.keys(used).length) { Object.assign(used, process.exitCode ? known : {}); save() } }
console.log(`\nAsked the AI ${asked} times. Saved ${Object.keys(used).length} steps.`)
