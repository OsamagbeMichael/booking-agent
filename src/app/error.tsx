'use client'

export default function Failed({ reset }: { reset: () => void }) {
  return <main className="wrap pt-20"><h1 className="text-4xl font-bold">The salon can’t open right now</h1><p className="mt-3">The database didn’t answer.</p><button type="button" className="btn btn-main mt-5" onClick={reset}>Try again</button></main>
}
