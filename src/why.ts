import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import data from '../lessons/012/cases.json' with { type: 'json' }
import { readTickets, count } from './report.ts'
import { evaluate, question } from './evidence.ts'
import { qwen } from './model.ts'
import { build, selectModel } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'

const card = selectModel()
const facts = count(readTickets('lessons/000/pay.json'))
assert.ok(facts.blocked.includes('PAY-103'))
console.log('程序统计', facts)
await withModel(card, async readyMs => {
  const rows = []
  for (const item of data.cases) {
    const sources = item.ids.map(id => {
      const source = data.records.find(r => r.id === id)
      if (!source) throw Error('缺少材料 ' + id)
      return source
    })
    const input = question(sources)
    const start = performance.now()
    const raw = await qwen(input)
    const result = evaluate(sources, raw)
    assert.equal(result.decision.conclusion, item.expected, '人工基准与规则不符')
    const row = { ...item, input, ...result, elapsedMs: Math.round(performance.now() - start) }
    console.log(item.name, JSON.stringify(raw), row.disposition, row.delivery, row.elapsedMs, 'ms')
    rows.push(row)
  }
  const accepted = rows.filter(r => r.accepted).length
  console.log('原答通过', accepted, '程序接管', rows.length - accepted)
  writeFileSync('.local/why.json', JSON.stringify({
    card, build, readyMs, facts, promptVersion: 'why-v1', rows
  }, null, 2))
})
