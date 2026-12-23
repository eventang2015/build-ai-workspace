import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { route } from '../../src/investigation-plan.ts'
import { InvalidRequest } from '../../src/errors.ts'
import trials from './proposals.json' with {type:'json'}

const cost = usage => usage.prompt_tokens+usage.completion_tokens
const units = trials.map(({result})=>cost(result.usage))
assert.throws(()=>route(trials[0].result.content,true),InvalidRequest)
for (const {result} of trials.slice(1)) assert.equal(route(result.content,true),'minutes')
assert.equal(units[0],123)
assert.equal(units.reduce((n,v)=>n+v,0),480)
console.log('调试记录',units,'合计 480，复算查询 0')
if (process.argv[2]) {
  const {calls,finished,sequence} = JSON.parse(readFileSync(process.argv[2],'utf8'))
  const {steps,spent,queries} = finished
  assert.equal(calls.length,4)
  assert.deepEqual(steps.map(s=>s.tool),['ticket','minutes'])
  assert.deepEqual(steps.map(s=>s.read.ref.id),['D','MIN'])
  assert.equal(queries,2)
  assert.equal(sequence.at(-1),queries)
  assert.equal(spent,steps.reduce((n,s)=>n+s.input+s.output,0))
  const amounts = calls.map(c=>cost(c.result.usage))
  assert.equal(amounts[2]+amounts[3],spent)
  console.log('实际调查',{requests:calls.length,queries,spent,total:amounts.reduce((a,b)=>a+b,0)})
}
