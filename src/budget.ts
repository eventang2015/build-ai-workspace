import { complete, type Message } from './model.ts'
import { measureChat } from './tokenizer.ts'

type Pair = [Message, Message]
export type Turn = { system: Message, history: Pair[], question: Message }
export type Counter = (messages: Message[]) => Promise<number>
export function assemble(turn: Turn, history = turn.history) {
  return [turn.system, ...history.flat(), turn.question]
}

export async function pack(turn: Turn, window: number, reserve: number, measure: Counter = measureChat) {
  if (![window,reserve].every(n => Number.isSafeInteger(n) && n > 0)) throw Error('预算应为正整数')
  const required = assemble(turn, [])
  let tokens = await measure(required)
  const minimum = tokens
  if (minimum + reserve > window) return { minimum, error: '必需项超限' } as const
  let messages = required
  const tried: number[] = []
  let kept = 0
  for (let i = turn.history.length - 1; i >= 0; i--) {
    const candidate = assemble(turn, turn.history.slice(i))
    const size = await measure(candidate)
    tried.push(size)
    if (size + reserve > window) break
    messages = candidate
    tokens = size
    kept++
  }
  return { minimum, messages, tokens, tried, dropped: turn.history.length - kept }
}

function units(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null
}
export function actual(usage: unknown, finish: unknown) {
  const data = usage as {prompt_tokens?: unknown, completion_tokens?: unknown} | null
  return { input: units(data?.prompt_tokens), output: units(data?.completion_tokens),
    truncated: finish === 'length' ? true : finish === 'stop' ? false : null }
}

export async function runTurn(turn: Turn, window: number, reserve: number,
  measure: Counter = measureChat, send = complete) {
  const start = performance.now()
  const plan = await pack(turn, window, reserve, measure)
  const prepareMs = Math.round(performance.now() - start)
  if (!plan.messages) return { plan, prepareMs, calls: 0 } as const
  const begin = performance.now()
  const reply = await send(plan.messages, { maxTokens: reserve }, 180_000)
  return { plan, prepareMs, calls: 1, elapsedMs: Math.round(performance.now() - begin),
    ...actual(reply.usage,reply.finish), raw: reply.content, finish: reply.finish } as const
}
