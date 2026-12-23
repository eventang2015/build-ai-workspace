import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const file = process.argv[2] ?? '.local/bank-compare.json'
const record = JSON.parse(readFileSync(file,'utf8'))
const q = record.cases.find(x=>x.id==='Q2')
const later = record.after.find(x=>x.id==='Q2')
const used = rows => rows.filter(r=>r.accepted).map(r=>r.id)
assert.equal(q.raw[0].id,'D1')
assert.deepEqual(used(q.local),['D2'])
assert.deepEqual(later.fresh,['D1'])
assert.deepEqual(used(later.old),[])
console.log(file,'本机',q.raw[0].id,used(q.local),'撤权后',later.fresh,used(later.old))
if (later.replayed===null) {
  assert.equal(q.service.mode,'待核对，缺服务记录')
  console.log('外部待验，无法比较归纳质量和速度')
} else {
  assert.equal(q.service.mode,'记录回放')
  assert.deepEqual(used(later.replayed),[])
  console.log('外部记录回放，宿主撤权后采用',used(later.replayed).length)
}
