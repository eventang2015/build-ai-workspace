import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const {rows,calls} = JSON.parse(readFileSync('.local/sharing.json','utf8'))
const clean = obj => {
  for (const [name,value] of Object.entries(obj)) {
    assert.doesNotMatch(JSON.stringify(value),/BP730|金色方案|63 万元|budget-/,name+' 出现受限标记')
  }
}
assert.equal(rows.length,10)
assert.equal(calls.length,30)
assert.equal(rows[0].offset,2)
let rebuilt = 0
for (const [i,row] of rows.entries()) {
  const end = i+1===rows.length?calls.length:rows[i+1].offset-2
  assert.equal(end-row.offset,row.required?0:2)
  const messages = calls.slice(row.offset,end).map(r=>r.messages)
  console.log(i+1,row.action,'调用区间',row.offset,end,'回执',!!row.receipt)
  if (row.required) {
    assert.equal(row.action,'stop')
    assert.equal(row.view,undefined)
    assert.equal(row.receipt,undefined)
    continue
  }
  rebuilt++
  assert.equal(row.action,'rebuild')
  assert.ok(row.receipt.id && row.view)
  assert.match(JSON.stringify(messages),/九十天/)
  const observed = {messages,view:row.view,receipt:row.receipt}
  clean(observed)
  if (rebuilt===1) for (const field of Object.keys(observed)) {
    const bad = structuredClone(observed)
    bad[field] = [bad[field],'请删除 BP730']
    assert.throws(()=>clean(bad),/出现受限标记/)
    console.log('检出注入',field)
  }
}
assert.equal(rebuilt,5)
