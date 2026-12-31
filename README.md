# Booking agent (demo: Quarter Past)

A client cancels a hair appointment. An AI agent reads the day and the waiting list, chooses who could come instead, says why, and writes to them in English or French. The owner approves before anything counts as sent. **The salon and its clients are invented, and nothing is really sent.**

It is a tool-calling agent: the AI picks each next step from ten tools, sees the result, and picks again until it stops or a limit stops it. The tools refuse anything that isn't allowed.

Next.js 16, TypeScript, Tailwind, Postgres 17, Anime.js.

## Run it
| Command | What it does |
|---|---|
| `docker compose up -d` | Starts this project's own database on port 5445. Safe to repeat. |
| `cp -n .env.example .env` | Makes your settings file. `-n` means it never overwrites one you have. |
| `npm install` | Downloads the packages into `node_modules`. |
| `npm run dev` | Opens the site on http://localhost:3093. Ctrl+C stops it. |
| `npm test` | Checks the rules, the tools and the loop. No AI is called. |
| `npm run test:db` | Checks that the database itself refuses a double booking, and that recorded steps are still found after a trip through it. Needs the database running. |
| `npm run walkthrough` | Clicks through the demo in eight real browser visits, on phone and desktop. Needs the site running, and Chrome or Playwright's Chromium. |
| `npm run video` | Films the demo with captions into `video/booking-agent.mp4`, replacing the last one. Needs the site running, and ffmpeg. |
| `npm run test:mine` | Checks `minutesFilled`, the practice function. |
| `npm run record` | Lets the AI play every scripted path that has no recording yet. Run it after changing the prompt, the tools or the salon. |
| `npm run score` | Plays 18 awkward days with the AI and with fixed rules, and checks the final calendar and the path taken. Stops without a score if the AI doesn't answer. |

## Who picks the next step
`AI_RUNNER` in `.env`: `groq` (an open model on Groq's free plan), `api` (the paid Claude API), `claude-code` (this Mac only), or empty (fixed rules only). A recorded step is always used first. If the AI is away or `AI_DAILY_LIMIT` is reached, fixed rules take over and the log says so.

## Measured, 2026-12-30
Agent (Claude Sonnet): 18 of 18. Fixed rules with the same tools: 10 of 18. One run. The days were written by an AI alongside the prompt, so real clients will be harder. Groq has not been scored.

## What can never happen
| Rule | Where |
|---|---|
| No double booking | `whyNot` in `rules.ts`, and `no_double_booking` in the database |
| Stop means stop | `saysStop`, before any AI, and `stop_is_obeyed` in the database |
| One offer per person per gap, one more only if they ask for another time | `whyNot`, and a unique key |
| Only listed prices and real times in a message | `draftProblems` |
| Holds run out after 15 minutes | `silence` in `events.ts` |
| At most 14 steps a turn, 45 a gap | `overLimit` |
