import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { selectModel, build } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { chat, type Message } from '../../src/model.ts'
import { count, readTickets } from '../../src/report.ts'
import { inspect } from '../../src/prompts.ts'
import dev from './dev.json' with { type: 'json' }

type Example = typeof dev.examples[number]
const rows = readTickets('lessons/000/pay.json')
export const variants = ['none-v1','one-v1','boundary-v1'] as const

export function makeMessages(variant: typeof variants[number], example: Example): Message[] {
  const messages: Message[] = [{ role: 'system', content:
    '请按完成数、阻塞编号、负责人、日期四行写交接。只用当前工单数据。没有阻塞写无，未给出的信息写未知。' }]
  if (variant !== 'none-v1') {
    messages.push(
      { role: 'user', content: `示例：EX-7 阻塞，负责人${example.owner}，交样日期${example.date}。` },
      { role: 'assistant', content: `完成数：0\n阻塞编号：EX-7\n负责人：${example.owner}\n日期：${example.date}` }
    )
  }
  if (variant === 'boundary-v1') {
    messages.push(
      { role: 'user', content: '边界示例：EX-8 已完成。没有分工记录。' },
      { role: 'assistant', content: '完成数：1\n阻塞编号：无\n负责人：未知\n日期：未知' }
    )
  }
  messages.push({ role: 'user', content: JSON.stringify({ 工单: rows, 说明: dev.note }) })
  return messages
}

export function fingerprint(messages: Message[]) {
  return createHash('sha256').update(JSON.stringify(messages)).digest('hex')
}

export function checkCopy(raw: string, example: Example) {
  const text = raw.normalize('NFKC').replace(/\s/g, '')
  const [month,day] = example.date.match(/\d+/g)!
  const date = new RegExp(`(?:^|[^0-9])0?${month}(?:月|[-/.])0?${day}(?:日|[^0-9]|$)`)
  const copied = []
  if (date.test(text)) copied.push('示例日期')
  if (text.includes(example.owner)) copied.push('示例人名')
  if (/EX-[78](?!\d)/.test(text)) copied.push('示例编号')
  return { copied, checks: inspect(rows, raw) }
}

if (import.meta.main) {
  const card = selectModel()
  await withModel(card, async readyMs => {
    const results = []
    for (const variant of variants) {
      for (const example of variant === 'none-v1' ? dev.examples.slice(0,1) : dev.examples) {
        const messages = makeMessages(variant, example)
        const start = performance.now()
        const raw = await chat(messages)
        const row = { variant, messages, hash: fingerprint(messages), raw,
          elapsedMs: Math.round(performance.now()-start), ...checkCopy(raw, example) }
        console.log(variant, JSON.stringify(raw), row.copied)
        results.push(row)
      }
    }
    writeFileSync('.local/examples.json', JSON.stringify({ card, build, readyMs, id: dev.id,
      expected: count(rows), temperature: 0, maxTokens: 128, results }, null, 2))
  })
}
