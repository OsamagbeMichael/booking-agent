/** Films the real demo at phone size with captions: 1080x1920, no sound. Needs `npm start` or `npm run dev`, and ffmpeg. Run: npm run video */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const url = process.env.URL ?? 'http://localhost:3093', dir = mkdtempSync(join(tmpdir(), 'booking-video-')), out = new URL('../video/booking-agent.mp4', import.meta.url).pathname.replaceAll('%20', ' ')
const browser = await chromium.launch({ channel: 'chromium' }).catch(() => chromium.launch({ channel: 'chrome' }))
const page = await (await browser.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 })).newPage()
await page.goto(url)
// The caption sits below the top 18% and away from the right edge, where Instagram puts its own buttons.
await page.addStyleTag({ content: `
  header, nextjs-portal { display: none !important } html { scroll-padding-top: 312px; scrollbar-width: none } body { padding-top: 312px; padding-bottom: 500px }
  #cap { position: fixed; inset: 0 0 auto; height: 306px; z-index: 9; background: var(--color-tomato); padding: 172px 76px 0 16px; font-size: 36px; line-height: 1.08; font-weight: 700; letter-spacing: -0.01em; text-wrap: balance }
  .tap { outline: 5px solid var(--color-ink) !important; outline-offset: 3px }` })
await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div id="cap"></div>'))

const frames = [], cdp = await page.context().newCDPSession(page)
cdp.on('Page.screencastFrame', ({ data, sessionId, metadata }) => { frames.push({ data, t: metadata.timestamp }); cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {}) })
const wait = (ms) => page.waitForTimeout(ms)
const say = (text) => page.evaluate((t) => { document.querySelector('#cap').textContent = t }, text)
const scroll = (top) => page.evaluate((y) => scrollTo({ top: y, behavior: 'smooth' }), top)
/** Shows which button is pressed, then presses it. */
const tap = async (name, nth = 0) => {
  const b = page.getByRole('button', { name, exact: true }).nth(nth); await b.waitFor({ timeout: 20_000 })
  await b.evaluate((x) => x.classList.add('tap')); await wait(650); await b.click()
}
const ready = (text) => page.getByRole('heading', { name: text }).first().waitFor({ timeout: 25_000 })

await say('9:02. A client cancels.'); await wait(400)
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1080, maxHeight: 1920 })
await wait(1500)
await tap('Find someone for 10:30'); await scroll(0); await wait(1500)
await say('150 minutes, gone. An AI agent looks for who could come.')
await ready('offer it to Geneviève?'); await scroll(0); await wait(1200)
await say('It says why it chose her. Nothing goes out until the owner says yes.'); await page.getByRole('heading', { name: 'offer it to' }).evaluate((h) => h.scrollIntoView({ behavior: 'smooth' })); await wait(4200)
await tap('Yes, send it'); await ready('Now you are Geneviève')
await say('But she asks: can I come at 3 instead?'); await wait(2600)
await tap('At 3 instead?'); await scroll(0); await wait(900)
await say('It moves her to Jun, then splits the empty time between two more people.')
await ready('offer these times?'); await scroll(0); await wait(3400)
await say('Three messages. One yes.'); await page.getByRole('heading', { name: 'offer these' }).evaluate((h) => h.scrollIntoView({ behavior: 'smooth' })); await wait(2600)
await tap('Yes, send all 3')
for (const who of ['Geneviève', 'Noor', 'Callum']) { await ready(`Now you are ${who}`); if (who === 'Geneviève') await say('They all say yes.'); await tap('Yes'); await scroll(0); await wait(1500) }
await ready('The chair is booked again'); await scroll(0); await say('The chair is booked again. Three people, not one.'); await wait(3600)
await say('18 awkward days. The agent got 18, fixed rules got 10.'); await page.getByRole('heading', { name: /^Tested on/ }).evaluate((h) => h.scrollIntoView({ behavior: 'smooth' })); await wait(4800)
await say('Demo salon, invented. The system is real.'); await scroll(0); await wait(2600)
const end = Date.now() / 1000
await cdp.send('Page.stopScreencast'); await browser.close()

// A busy computer films slower. Never let the reel pass 58 seconds.
const speed = Math.min(1, 58 / (end - frames[0].t))
let list = ''
frames.forEach((f, i) => { const file = join(dir, `${i}.jpg`); writeFileSync(file, Buffer.from(f.data, 'base64')); list += `file '${file}'\nduration ${Math.max(0.001, ((frames[i + 1]?.t ?? end) - f.t) * speed).toFixed(4)}\n` })
writeFileSync(join(dir, 'list.txt'), `${list}file '${join(dir, `${frames.length - 1}.jpg`)}'\n`) // the last picture is named twice, or ffmpeg drops its length
mkdirSync(new URL('../video/', import.meta.url), { recursive: true })
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(dir, 'list.txt'), '-vf', 'scale=1080:1920:flags=lanczos,fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '18', '-preset', 'fast', '-t', String((end - frames[0].t) * speed), '-movflags', '+faststart', out])
console.log(`${frames.length} frames, filmed ${(end - frames[0].t).toFixed(1)} seconds, saved at up to 58: ${out}`)
