'use client'

import { useState } from 'react'
import { quickReplies, quickText, type QuickReply } from '@/lib/replies'
import { clock12, minutesFilled, type Visit, type World } from '@/lib/rules'
import { chairById, salon, services } from '@/lib/salon'
import { first } from './book'

export type Act = (body: Record<string, unknown>) => void
type Props = { world: World; busy: boolean; act: Act }

/** Whatever needs a person now, and nothing else. */
export function Panel({ world, busy, act }: Props) {
  const gap = world.gap!, held = world.visits.filter((v) => v.state === 'held')
  const drafts = held.filter((v) => v.stage === 'draft'), answered = held.filter((v) => v.stage === 'answered'), sent = held.filter((v) => v.stage === 'sent')

  if (gap.state === 'closed') return <Closed world={world} busy={busy} act={act} />
  if (gap.state === 'working') return <h2 className="text-3xl leading-tight font-bold text-balance" aria-live="polite">The agent is working on it</h2>
  if (drafts.length || answered.length) return (
    <div className="space-y-6">
      {answered.map((v) => <Question key={v.id} visit={v} message={gap.message} busy={busy} act={act} />)}
      {drafts.length > 0 && <Approve key={drafts.map((v) => v.id + v.drafts).join()} drafts={drafts} busy={busy} act={act} />}
    </div>
  )
  return (
    <div className="space-y-8">
      {sent.map((v) => <Phone key={v.id} visit={v} world={world} busy={busy} act={act} />)}
      <button type="button" className="btn btn-quiet w-full" disabled={busy} onClick={() => act({ do: 'silence' })}>{sent.length > 1 ? 'Nobody answers' : `${first(sent[0]?.name ?? '')} doesn’t answer`}</button>
    </div>
  )
}

function Approve({ drafts, busy, act }: { drafts: Visit[]; busy: boolean; act: Act }) {
  const [edits, setEdits] = useState<Record<string, string>>({})
  const label = drafts.length === 1 ? 'Yes, send it' : drafts.length === 2 ? 'Yes, send both' : `Yes, send all ${drafts.length}`
  return (
    <form onSubmit={(e) => { e.preventDefault(); act({ do: 'approve', edits }) }}>
      <h2 className="text-3xl leading-tight font-bold text-balance">{salon.owner}, {drafts.length === 1 ? `offer it to ${first(drafts[0].name)}?` : 'offer these times?'}</h2>
      {drafts.map((v) => (
        <div key={v.id} className="mt-5">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor={`draft-${v.id}`} className="font-bold">{v.name}, {clock12(v.start)} with {chairById(v.chair)!.name}</label>
            <button type="button" disabled={busy} className="min-h-9 shrink-0 cursor-pointer underline underline-offset-4" onClick={() => act({ do: 'skip', client: v.clientId })}>Not {first(v.name)}</button>
          </div>
          <p className="mb-2 text-pretty text-soft">{v.why}</p>
          <textarea id={`draft-${v.id}`} className="field field-sizing-content min-h-24 resize-none" maxLength={500} required lang={isFr(v) ? 'fr' : 'en'} value={edits[v.clientId!] ?? v.text ?? ''} onChange={(e) => setEdits({ ...edits, [v.clientId!]: e.target.value })} />
        </div>
      ))}
      <button className="btn btn-main mt-4 w-full" disabled={busy}>{label}</button>
    </form>
  )
}
const isFr = (v: Visit) => /^Bonjour/.test(v.text ?? '')

function Phone({ visit: v, world, busy, act }: Props & { visit: Visit }) {
  const [text, setText] = useState('')
  const client = world.list.find((c) => c.id === v.clientId)!, name = first(v.name)
  const send = (words: string) => act({ do: 'reply', client: v.clientId, text: words })
  return (
    <div>
      <h2 className="text-3xl leading-tight font-bold">Now you are {name}</h2>
      <p lang={client.lang} className="mt-4 rounded-2xl rounded-bl-sm bg-white px-4 py-3 text-pretty">{v.text}</p>
      <p className="mt-1.5 text-base text-soft">{salon.name}, {salon.phone}. Held until {clock12(v.expires!)}. Reply STOP to end messages.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {(Object.keys(quickReplies) as QuickReply[]).map((k) => (
          <button key={k} type="button" className="btn btn-quiet px-4" disabled={busy} title={quickText(k, client)} onClick={() => send(quickText(k, client))}>{quickReplies[k].label}</button>
        ))}
      </div>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(text) }}>
        <input className="field" aria-label={`Write as ${name}`} placeholder={client.lang === 'fr' ? 'Ou écrivez votre réponse' : 'Or write your own answer'} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn btn-quiet" disabled={busy || !text.trim()}>Send</button>
      </form>
    </div>
  )
}

function Question({ visit: v, message, busy, act }: { visit: Visit; message: string | null; busy: boolean; act: Act }) {
  return (
    <div>
      <h2 className="text-3xl leading-tight font-bold text-balance">{salon.owner}, this one is yours to decide</h2>
      <p className="mt-3 text-pretty">{first(v.name)} wrote: “{v.reply}”</p>
      <p className="mt-2 text-pretty text-soft">{message}</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-main" disabled={busy} onClick={() => act({ do: 'book', client: v.clientId })}>Book {first(v.name)}</button>
        <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => act({ do: 'skip', client: v.clientId })}>Offer it on</button>
      </div>
    </div>
  )
}

function Closed({ world, busy, act }: Props) {
  const gap = world.gap!, filled = minutesFilled(gap, world.visits)
  const booked = world.visits.filter((v) => v.run === gap.id && v.state === 'booked').sort((a, b) => a.start - b.start)
  return (
    <div>
      <h2 className="text-3xl leading-tight font-bold text-balance">{booked.length ? 'The chair is booked again' : 'Nobody could take it'}</h2>
      {booked.length > 0
        ? <ul className="mt-3 space-y-1">{booked.map((v) => <li key={v.id}><b>{v.name}</b>, {clock12(v.start)} with {chairById(v.chair)!.name}, {services[v.service].en.toLowerCase()}</li>)}</ul>
        : <p className="mt-3 text-pretty">{gap.message}</p>}
      {filled !== null && <p className="mt-2">{filled} of {gap.end - gap.start} minutes filled.</p>}
      <p className="mt-4 text-pretty">Pick any later visit in the day to cancel it, and the agent starts again.</p>
      <button type="button" className="btn btn-main mt-4 w-full" disabled={busy} onClick={() => act({ do: 'start' })}>Start the day again</button>
    </div>
  )
}
