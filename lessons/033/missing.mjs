import assert from 'node:assert/strict'
import { batches, expected, current, query } from './sample.ts'
import { byRule } from '../../src/rerank.ts'
import { binding } from '../../src/handoff.ts'

const [first] = await batches()
for (const remove of [false, true]) {
  const items = first.items.filter(({chunk}) => !remove || chunk.key !== expected)
  const rows = byRule(query, items, current).map(({key,valid,exact}) => {
    const {chunk} = items.find(row => row.chunk.key === key)
    const fields = binding({id:'M1',project:'PAY',text:chunk.text.trim()})
    return {key,valid,exact,matched:fields.source === 'M1',text:chunk.text.trim()}
  })
  const usable = rows.filter(r => r.valid && r.exact && r.matched)
  console.table(rows)
  console.log('有效且同号',rows.filter(r=>r.valid && r.exact).length,'能支持',usable.length)
  assert.ok(rows[0].valid && rows[0].exact)
  assert.ok(rows.some(r=>r.key.startsWith('HISTORY:') && !r.valid && r.matched))
  assert.deepEqual(usable.map(r=>r.key),remove ? [] : [expected])
  if (remove) console.log('召回失败，责任与期限未核实')
}
