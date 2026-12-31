import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import { systemPrompt } from './prompt.ts'
import { tools, type Call, type ToolName } from './tools.ts'

export class AiError extends Error {}

const schemaOf = (name: ToolName) => {
  const schema = z.toJSONSchema(tools[name].args, { target: 'draft-7', override: ({ jsonSchema: s }) => {
    for (const word of ['minimum', 'maximum', 'exclusiveMinimum', 'minLength', 'maxLength', 'pattern'] as const) delete s[word]
  } })
  delete schema.$schema
  return schema
}
const names = Object.keys(tools) as ToolName[]
const toolList = names.map((name) => ({ name, description: tools[name].about, schema: schemaOf(name) }))

/** Same rules, same tools and same log always give the same fingerprint. Change the prompt and every recording is out of date. */
export const fingerprint = (question: string) => createHash('sha256').update(`${systemPrompt}\n${JSON.stringify(toolList)}\n${question}`).digest('hex').slice(0, 24)

export const callSchema = z.object({ tool: z.enum(names as [ToolName, ...ToolName[]]), args: z.record(z.string(), z.unknown()) })

/** One question in, one tool call out. AI_RUNNER picks who answers. The loop, the tools and the refusals stay the same. */
export function askAi(question: string): Promise<Call> {
  if (process.env.AI_RUNNER === 'groq') return groq(question)
  if (process.env.AI_RUNNER === 'claude-code' && process.env.NODE_ENV !== 'production') return claudeCode(question)
  if (process.env.AI_RUNNER === 'api') return api(question)
  return Promise.reject(new AiError('No AI is set up'))
}

const usable = (tool: unknown, args: unknown): Call => {
  const call = callSchema.safeParse({ tool, args })
  if (!call.success) throw new AiError('The AI gave no usable tool call')
  return call.data
}

/** An open model on Groq's free plan. It makes one tool call at a time, which is what this loop wants. */
async function groq(question: string): Promise<Call> {
  if (!process.env.GROQ_API_KEY) throw new AiError('GROQ_API_KEY is missing')
  let response: Response
  try {
    response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: process.env.AI_MODEL || 'openai/gpt-oss-120b',
        messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: question }],
        tools: toolList.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.schema } })),
        reasoning_effort: 'low',
        max_completion_tokens: 1200,
      }),
      signal: AbortSignal.timeout(20_000),
    })
  } catch {
    throw new AiError('Groq could not be reached')
  }
  const reply = await response.json().catch(() => null)
  if (!response.ok) throw new AiError(`Groq failed (${response.status}): ${String(reply?.error?.message ?? 'no reason given').slice(0, 300)}`)
  const made = reply?.choices?.[0]?.message?.tool_calls?.[0]?.function
  try {
    return usable(made.name, JSON.parse(made.arguments))
  } catch {
    throw new AiError('Groq gave no usable tool call')
  }
}

/** The paid Claude API. */
async function api(question: string): Promise<Call> {
  try {
    const reply = await new Anthropic({ timeout: 60_000 }).messages.create({
      model: process.env.AI_MODEL || 'claude-opus-5-6',
      max_tokens: 4000,
      system: [{ type: 'text', text: systemPrompt, cache_control: { type: 'ephemeral' } }],
      tools: toolList.map((t) => ({ name: t.name, description: t.description, input_schema: t.schema as Anthropic.Tool.InputSchema })),
      tool_choice: { type: 'auto', disable_parallel_tool_use: true },
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: question }],
    })
    const made = reply.content.find((b) => b.type === 'tool_use')
    return usable(made?.name, made?.input)
  } catch (error) {
    if (error instanceof AiError) throw error
    if (error instanceof Anthropic.AuthenticationError) throw new AiError('The Claude API sign-in did not work')
    if (error instanceof Anthropic.RateLimitError) throw new AiError('The Claude API is busy or over its limit')
    throw new AiError(`The Claude API failed: ${error instanceof Error ? error.message : error}`)
  }
}

/** Claude Code has its own tools, switched off here. Ours are described in the prompt, and the answer's shape makes it pick one. */
const cliPrompt = `${systemPrompt}\n\n<tools>\n${toolList.map((t) => `${t.name}: ${t.description}\nargs: ${JSON.stringify((t.schema as { properties: unknown }).properties)}`).join('\n')}\n</tools>\nReturn {"tool": name, "args": {...}} with every arg of that tool.`
const cliSchema = JSON.stringify({ type: 'object', properties: { tool: { type: 'string', enum: names }, args: { type: 'object' } }, required: ['tool', 'args'], additionalProperties: false })

/** Uses this Mac's Claude Code sign-in and its usage limit. For recording and trying the demo here, never for a live site. */
function claudeCode(question: string) {
  return new Promise<Call>((resolve, reject) => {
    const run = spawn('claude', [
      '--print', '--restricted', '--tools', '', '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence',
      '--output-format', 'json', '--model', process.env.AI_MODEL || 'sonnet', '--effort', 'low',
      '--system-prompt', cliPrompt, '--json-schema', cliSchema,
    ], { cwd: tmpdir(), timeout: 90_000 })
    let out = '', err = ''
    run.stdout.on('data', (d) => (out += d))
    run.stderr.on('data', (d) => (err += d))
    run.on('error', () => reject(new AiError('Claude Code is not installed here')))
    run.on('close', () => {
      try {
        const reply = JSON.parse(out)
        if (reply.is_error) throw new Error(String(reply.result).slice(0, 200))
        resolve(usable(reply.structured_output?.tool, reply.structured_output?.args))
      } catch (error) {
        reject(new AiError(`Claude Code failed: ${err.slice(-200) || (error instanceof Error ? error.message : error)}`))
      }
    })
    run.stdin.end(question)
  })
}
