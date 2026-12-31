/** The loop. An agent is this: ask for one step, do it, show it the result, ask again, until it stops itself or a limit stops it. */
import { AiError } from './ai.ts'
import { backupStep } from './backup.ts'
import { handOver, overLimit } from './events.ts'
import { userPrompt } from './prompt.ts'
import type { World } from './rules.ts'
import { runTool, type Call } from './tools.ts'

export type Asked = { call: Call; recorded: boolean }
export type Ask = (question: string) => Promise<Asked>

/** One step. If no AI answers, the fixed rules choose, and the log says so. */
export async function chooseStep(world: World, ask: Ask): Promise<(now: World) => World> {
  if (overLimit(world)) return handOver
  try {
    const { call, recorded } = await ask(userPrompt(world))
    return (now) => runTool(now, call, 'ai', recorded)
  } catch (error) {
    if (!(error instanceof AiError)) throw error
    console.error('the AI gave no step:', error.message)
    return (now) => runTool(now, backupStep(now), 'rules')
  }
}

/** Steps until the agent waits or closes. The website does the same thing, one request per step. */
export async function runTurn(world: World, ask: Ask): Promise<World> {
  while (world.gap?.state === 'working') world = (await chooseStep(world, ask))(world)
  return world
}
