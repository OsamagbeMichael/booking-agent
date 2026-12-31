/** Plays all scenarios with the AI and again with the fixed rules, then checks the final calendar and the path. Run: npm run score. One group: -- --only=price */
import { writeFileSync } from 'node:fs'
import { askAi, AiError } from '../src/lib/ai.ts'
import { play } from './play.ts'
import { scenarios } from './scenarios.ts'

const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7)
const chosen = scenarios.filter((s) => !only || new RegExp(only, 'i').test(s.name))
const started = Date.now(), results: Awaited<ReturnType<typeof one>>[] = []
/** The AI must answer. If it can't, the run stops: the fixed rules must never be counted as the agent. */
class NoAnswer extends Error {}
const ai = async (q: string) => {
  try { return { call: await askAi(q).catch(() => askAi(q)), recorded: false } }
  catch (error) { throw new NoAnswer(error instanceof Error ? error.message : String(error)) }
}
const rules = async () => { throw new AiError('off') }
async function one(s: (typeof scenarios)[number]) {
  const [a, b] = await Promise.all([play(s, ai), play(s, rules)])
  return { name: s.name, ai: a, rules: b }
}
console.error = () => {}
// Six at a time, so this Mac stays usable.
const queue = chosen.map((s, i) => ({ s, i }))
try {
  await Promise.all(Array.from({ length: 6 }, async () => { for (let j = queue.shift(); j; j = queue.shift()) results[j.i] = await one(j.s) }))
} catch (error) {
  if (!(error instanceof NoAnswer)) throw error
  console.log(`NO SCORE. The AI did not answer: ${error.message}`)
  process.exit(1)
}
for (const r of results) {
  console.log(`${r.ai.wrong.length ? 'MISS' : 'ok  '} ${r.name}${r.ai.wrong.length ? `: ${r.ai.wrong.join('; ')}` : ''}  [fixed rules: ${r.rules.wrong.length ? r.rules.wrong.join('; ') : 'ok'}]`)
  if (r.ai.wrong.length || process.argv.includes('--show')) console.log(r.ai.world.log.map((l) => `      ${l.by} ${l.tool ?? ''} ${l.tool ? JSON.stringify(l.args) : ''} ${l.why ? `(${l.why})` : ''} -> ${l.result.replace(/\n/g, ' / ').slice(0, 260)}`).join('\n'))
}
const right = (who: 'ai' | 'rules') => results.filter((r) => !r[who].wrong.length).length
const calls = results.flatMap((r) => r.ai.world.log.filter((l) => l.by !== 'event'))
console.log(`\nAgent: ${right('ai')} of ${results.length}. Fixed rules alone: ${right('rules')} of ${results.length}. Tool calls: ${calls.length}, refused: ${calls.filter((l) => !l.ok).length}. ${Math.round((Date.now() - started) / 1000)} s`)
if (!only) writeFileSync(new URL('../src/lib/score.json', import.meta.url), `${JSON.stringify({ date: new Date().toLocaleDateString('en-CA'), model: process.env.AI_MODEL || (process.env.AI_RUNNER === 'claude-code' ? 'Claude Sonnet' : process.env.AI_RUNNER), rows: results.map((r) => ({ name: r.name, agent: !r.ai.wrong.length, rules: !r.rules.wrong.length })) }, null, 1)}\n`)
if (!only) writeFileSync(new URL('./last-drafts.txt', import.meta.url), results.map((r) => `${r.name}\n${r.ai.seen.drafts.map((d) => `  ${d}`).join('\n')}\n  END: ${r.ai.world.gap!.message}`).join('\n'))
