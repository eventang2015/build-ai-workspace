import assert from 'node:assert/strict'
import { samples } from './sample.ts'
import { verifyDraft } from '../../src/risk-case.ts'
import record from './observed.json' with {type:'json'}

const {complete} = samples()
const run = record.runs.find(r=>r.name==='complete')
assert.deepEqual(run.result.branches.risk.evidence,complete.risk)
assert.deepEqual(run.result.branches.numbers.evidence,complete.numbers)
const ids = complete.risk.facts.map(f=>f.ref.id)
assert.deepEqual(ids,['D','MIN','T17-E1'])
assert.equal(complete.numbers.source.ref.id,'NOW')
console.log('风险',ids,'数字',complete.numbers.source.ref.id)
assert.deepEqual(run.calls.map(c=>c.role),['risk','numbers','writer','reviewer'])
let end = 0
let tokens = 0
for (const call of run.calls) {
  console.log(call.role,end,end+call.ms)
  end += call.ms
  tokens += call.input+call.output
}
assert.equal(tokens,run.usage)
console.log('串行请求合计',end,'理想双槽算例',end-Math.min(run.calls[0].ms,run.calls[1].ms))
for (const row of record.negatives) {
  const valid = verifyDraft(complete,row.draft)
  assert.equal(valid,false)
  console.log('原审核意见',row.review.accept,'独立核对',valid,row.draft)
}
