import { callSchema, fingerprint } from './ai.ts'
import answers from './recorded.json' with { type: 'json' }
import type { Call } from './tools.ts'

/** Steps the AI chose once, before the demo went online, for the opening gap and the one-tap answers. */
export function recordedStep(question: string, from = answers as Record<string, unknown>): Call | null {
  const call = callSchema.safeParse(from[fingerprint(question)])
  return call.success ? call.data : null
}
