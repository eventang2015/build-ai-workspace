import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const path = process.argv[2]
const record = JSON.parse(readFileSync(path ?? new URL('observed.json',import.meta.url),'utf8'))
const input = record.costs.reduce((n,c)=>n+c.tokens,0)
const required = input+record.reserve
console.log(path ?? '随书记录',{input,reserve:record.reserve,required,engine:record.window})
assert.equal(record.window,2048)
assert.equal(record.stopped.length,2)
for (const row of record.stopped) {
  assert.equal(row.window,required-1)
  assert.equal(row.calls,0)
  assert.match(row.error,/缩小任务范围/)
  console.log(row.mode,row.window,row.calls,row.error)
}
const {window,calls,response} = record.removed
assert.equal(calls,1)
assert.equal(window,record.window)
assert.match(response.markdown,/交样责任：未核实 · 期限：未核实/)
console.log('撤权后',window,calls,response.content,response.errors,response.markdown)
if (!path) {
  assert.equal(required,379)
  assert.deepEqual(response.errors,['owner'])
}
