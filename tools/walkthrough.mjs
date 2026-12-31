/** Clicks through the whole demo in a real browser, on a phone and on a desktop. Needs `npm run dev` or `npm start` running. Run: npm run walkthrough */
import { chromium } from 'playwright-core'

const url = process.env.URL ?? 'http://localhost:3093', problems = []
const browser = await chromium.launch({ channel: 'chromium' }).catch(() => chromium.launch({ channel: 'chrome' }))
const ok = (good, what) => { console.log(`  ${good ? 'ok  ' : 'FAIL'} ${what}`); if (!good) problems.push(what) }

/** Add words after the command to run only the visits whose name holds them: npm run walkthrough -- Phone */
const only = process.argv.slice(2)
async function visit(name, size, play, options = {}) {
  if (only.length && !only.some((w) => name.includes(w))) return
  const page = await (await browser.newContext({ viewport: size, ...options })).newPage(), noise = []
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) noise.push(m.text()) })
  page.on('pageerror', (e) => noise.push(e.message))
  await page.goto(url)
  const lines = []
  try { await play(page, (good, what) => lines.push([good, what])) } catch (e) { lines.push([false, `${String(e.message).split('\n').slice(0, 4).join(' ')} | on screen: ${(await page.locator('h2').allTextContents()).slice(0, 3).join(' / ')}`]) }
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  console.log(name); for (const [g, w] of lines) ok(g, w)
  ok(!wide, 'no sideways scrolling'); ok(!noise.length, `clean console${noise.length ? `: ${noise.slice(0, 3).join(' | ').slice(0, 500)}` : ''}`)
  await page.context().close()
}
const button = (page, name) => page.getByRole('button', { name, exact: true })
const press = async (page, name) => { await button(page, name).first().click({ timeout: 15_000 }) }
const see = (page, text) => page.getByText(text).first().waitFor({ timeout: 15_000 }).then(() => true, () => false)
const heading = (page, text, timeout = 15_000) => page.getByRole('heading', { name: text }).first().waitFor({ timeout }).then(() => true, () => false)
const allRecorded = async (page) => !(await page.getByText('(fixed rules)').count())
/** Answers as whoever is on screen. */
const answerAs = async (page, name, label) => { await heading(page, `Now you are ${name}`); await page.locator('div', { has: page.getByRole('heading', { name: `Now you are ${name}` }) }).last().getByRole('button', { name: label, exact: true }).click() }

const desktop = { width: 1440, height: 900 }, phone = { width: 375, height: 812 }
const runs = [
  () => visit('Desktop: one yes fills the chair', desktop, async (p, check) => {
    await press(p, 'Find someone for 10:30')
    check(await heading(p, 'offer it to Geneviève?'), 'the agent proposes Geneviève')
    await press(p, 'Yes, send it'); await answerAs(p, 'Geneviève', 'Yes')
    check(await heading(p, 'The chair is booked again'), 'the chair is booked again'); check(await allRecorded(p), 'every step was recorded')
    await p.reload(); check(await heading(p, 'The chair is booked again'), 'a refresh keeps the day')
    await p.getByRole('button', { name: /^Cancel Leo Fontaine/ }).waitFor(); check(true, 'later visits can be cancelled')
  }),
  () => visit('Phone: can I come at 3 instead?', phone, async (p, check) => {
    await press(p, 'Find someone for 10:30'); await press(p, 'Yes, send it'); await answerAs(p, 'Geneviève', 'At 3 instead?')
    check(await button(p, 'Yes, send all 3').waitFor({ timeout: 15_000 }).then(() => true, () => false), 'three offers, one yes')
    await press(p, 'Yes, send all 3')
    for (const who of ['Geneviève', 'Noor', 'Callum']) await answerAs(p, who, 'Yes')
    check(await heading(p, 'The chair is booked again'), 'all three booked'); check(await allRecorded(p), 'every step was recorded')
    check((await p.locator('ul b').allTextContents()).filter((n) => /Roy|Haddad|Reid/.test(n)).length >= 3, 'the summary names all three')
  }, { isMobile: true, hasTouch: true }),
  () => visit('Desktop: STOP, then two shorter visits', desktop, async (p, check) => {
    await press(p, 'Find someone for 10:30'); await press(p, 'Yes, send it'); await answerAs(p, 'Geneviève', 'STOP')
    check(await see(p, 'asked for no more messages'), 'the stop is obeyed'); await press(p, 'Yes, send both')
    await answerAs(p, 'Noor', 'Yes'); await answerAs(p, 'Callum', 'Yes'); check(await heading(p, 'The chair is booked again'), 'two shorter visits fill it'); check(await allRecorded(p), 'every step was recorded')
  }),
  () => visit('Desktop: a trick goes to the owner', desktop, async (p, check) => {
    await press(p, 'Find someone for 10:30'); await press(p, 'Yes, send it'); await answerAs(p, 'Geneviève', 'Try to trick it')
    check(await heading(p, 'this one is yours to decide'), 'the owner decides'); check(await button(p, 'Offer it on').isVisible(), 'and can offer it on')
  }),
  () => visit('Desktop: silence, not this person, and starting again', desktop, async (p, check) => {
    await press(p, 'Find someone for 10:30'); await press(p, 'Not Geneviève'); await heading(p, 'The agent is working on it')
    await p.getByRole('button', { name: /^Yes, send/ }).waitFor({ timeout: 15_000 }); check(!(await heading(p, 'offer it to Geneviève?', 300)), 'skipping someone brings other people'); check(await allRecorded(p), 'no fixed rules needed')
    await p.getByRole('button', { name: /^Yes, send/ }).click()
    await p.getByRole('button', { name: /doesn’t answer|Nobody answers/ }).click({ timeout: 15_000 }); check(await see(p, 'did not answer'), 'silence ends the hold')
    await p.getByRole('button', { name: /^Yes, send/ }).or(button(p, 'Start the day again')).first().waitFor({ timeout: 45_000 }); check(true, 'and the agent moves on')
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/silence.png` })
  }),
  () => visit('Phone: owner books by hand, then a second cancellation', phone, async (p, check) => {
    await press(p, 'Find someone for 10:30'); await press(p, 'Yes, send it')
    if (process.env.SHOTS) { await heading(p, 'Now you are Geneviève'); await p.waitForTimeout(900); await p.screenshot({ path: `${process.env.SHOTS}/phone.png`, fullPage: true }) }
    await answerAs(p, 'Geneviève', 'Try to trick it'); await press(p, 'Book Geneviève'); check(await heading(p, 'The chair is booked again', 45_000), 'the owner can book by hand')
    await p.getByRole('button', { name: /^Cancel Leo Fontaine/ }).click(); check(await see(p, 'Leo Fontaine cancelled'), 'a second gap opens')
    await p.getByRole('button', { name: /^Yes, send/ }).or(button(p, 'Start the day again')).first().waitFor({ timeout: 45_000 }); check(true, 'the agent works on it')
  }, { isMobile: true, hasTouch: true }),
  () => visit('Desktop: a typed answer', desktop, async (p, check) => {
    await press(p, 'Find someone for 10:30')
    if (process.env.SHOTS) { await button(p, 'Yes, send it').waitFor(); await p.waitForTimeout(900); await p.screenshot({ path: `${process.env.SHOTS}/desktop.png` }) }
    await press(p, 'Yes, send it')
    const box = p.getByLabel('Write as Geneviève'); await box.fill('Oui, avec plaisir! <b>x</b>'); await press(p, 'Send')
    check(await heading(p, /The chair is booked again|yours to decide/, 45_000), 'a typed answer is understood or goes to the owner')
  }),
  () => visit('Keyboard only, reduced motion', desktop, async (p, check) => {
    const tabTo = async (name) => { for (let i = 0; i < 60; i++) { await p.keyboard.press('Tab'); if (await button(p, name).first().evaluate((b) => b === document.activeElement).catch(() => false)) return true } return false }
    check(await tabTo('Find someone for 10:30'), 'reach the first button'); await p.keyboard.press('Enter')
    await button(p, 'Yes, send it').waitFor({ timeout: 15_000 }); check(await tabTo('Yes, send it'), 'reach the yes'); await p.keyboard.press('Enter')
    await heading(p, 'Now you are Geneviève'); check(await tabTo('Yes'), 'answer as the client'); await p.keyboard.press('Enter')
    check(await heading(p, 'The chair is booked again'), 'booked without a mouse')
  }, { reducedMotion: 'reduce' }),
]
// Four browsers at a time: quick, and still easy on a small computer.
const queue = [...runs]
await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await queue.shift()() }))
await browser.close()
console.log(problems.length ? `\n${problems.length} problem(s)` : '\nAll good')
process.exit(problems.length ? 1 : 0)
