/** Plays one path against the running server and times every step. Run: node tools/path.mjs three */
const url = `${process.env.URL ?? 'http://localhost:3093'}/api/day`, words = { yes: 'Yes please', three: 'Can I come at 3 instead?', stop: 'STOP', no: 'No thanks' }
let cookie = ''
async function send(body) {
  const t = Date.now(), r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', cookie, origin: new URL(url).origin }, body: JSON.stringify(body) })
  cookie = r.headers.getSetCookie?.()[0]?.split(';')[0] ?? cookie
  const w = await r.json(), last = w.log?.at(-1)
  console.log(`${String(Date.now() - t).padStart(6)} ms  ${body.do.padEnd(8)} ${r.status} ${w.error ?? `${w.gap?.state ?? '-'}  ${last ? `${last.by} ${last.tool} ${last.args.client ?? ''} ${last.recorded ? 'recorded' : ''} ${last.ok ? '' : 'REFUSED'}` : ''}`}`)
  return w
}
const run = async (w) => { while (w.gap?.state === 'working') w = await send({ do: 'step', seen: w.log.length }); return w }
await send({ do: 'start' })
await run(await send({ do: 'cancel', chair: 'mira', start: 630 }))
for (const word of process.argv.slice(2)) { await send({ do: 'approve', edits: {} }); await run(await send({ do: 'reply', client: 'genevieve', text: words[word] })) }
