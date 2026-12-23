import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

for (const [name,signal,attempt,results,receipts] of [['甲',true,2,1,1],['乙',false,1,0,0]]) {
  console.log('历史摘录',name,{按计划退出:signal,观察到重复:results>1 || receipts>1,
    观察到恢复:attempt===2 && results===1 && receipts===1})
}
const doc = JSON.parse(readFileSync(process.argv[2] ?? new URL('observed.json',import.meta.url),'utf8'))
const data = doc.proof ?? doc
assert.equal(data.scenarios.length,15)
const stages = [0,5,10].map(i=>data.scenarios.slice(i,i+5))
const final = stages[2]
assert.equal(new Set(final.map(s=>s.id)).size,5)
for (const group of stages) {
  assert.deepEqual(group.map(s=>s.id),final.map(s=>s.id))
}
const held = stages.map(group=>group.find(s=>s.handle==='reader2'))
assert.deepEqual(held.map(s=>s.state),['manual','manual','complete'])
assert.deepEqual(held.map(s=>!!s.receipt),[false,false,true])
assert.ok(held[2].history.some(h=>h.event==='released'))
const checks = final.map(s=>{
  const calls = data.attempts.filter(a=>a.id===s.id)
  return {handle:s.handle,calls:calls.length,state:s.state,receipt:!!s.receipt}
})
console.table(checks)
assert.deepEqual(checks.map(r=>r.calls),[2,1,4,1,1])
assert.equal(data.attempts.length,9)
assert.equal(checks.filter(r=>r.receipt).length,2)
assert.deepEqual(data.final,[5,2,2])
