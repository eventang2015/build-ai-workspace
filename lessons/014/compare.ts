import { writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { endpoint, chat } from '../../src/model.ts'
import { readTickets, count } from '../../src/report.ts'
import { bounded, brief, inspect, messagesFor } from '../../src/prompts.ts'
import { build, selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import inputs from './input.json' with { type: 'json' }

const card = selectModel()
const tickets = readTickets('lessons/000/pay.json')
await withModel(card, async readyMs => {
  const response = await fetch(new URL('/props', endpoint), { redirect: 'error', signal: AbortSignal.timeout(5000) })
  if (!response.ok) throw Error('无法读取聊天模板')
  const template = createHash('sha256').update((await response.json()).chat_template).digest('hex')
  const rows = []
  for (const input of inputs) {
    for (const [version, instruction] of [['brief-v1', brief], ['bounded-v1', bounded]]) {
      const messages = messagesFor(tickets, input.note, instruction)
      const start = performance.now()
      const raw = await chat(messages)
      const item = { id: input.id, version, messages, raw, elapsedMs: Math.round(performance.now()-start),
        checks: inspect(tickets, raw) }
      console.log(input.id, version, JSON.stringify(raw), item.checks)
      rows.push(item)
    }
  }
  writeFileSync('.local/prompts.json', JSON.stringify({
    card, build, template, readyMs, temperature: 0, maxTokens: 128, facts: count(tickets), rows
  }, null, 2))
})
