import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const doc=JSON.parse(readFileSync(process.argv[2] ?? new URL('observed.json',import.meta.url),'utf8'))
const {paths}=doc.proof??doc
function decide(result){
  if(result.kind==='committed' && result.receipt) return 'reuse'
  if(result.kind==='rolled-back') return 'review-permission'
  return 'handoff'
}
assert.deepEqual(paths.map(p=>p.method),['direct','queue'])
for(const p of paths){
  const {failed,lost}=p.lost.proof
  const {receipt,recovered,before,after,final}=p.next.proof
  assert.deepEqual(failed.receipts,[])
  assert.ok(receipt)
  for(const phase of [lost,recovered,final]){
    assert.deepEqual(phase.receipts,[receipt])
    assert.equal(phase.inbox,6)
  }
  assert.deepEqual([before,after,final.events],[200,403,['published','withdrawn']])
  const visible=decide({kind:'committed',receipt})
  const hidden=decide({kind:'unknown'})
  assert.equal(visible,'reuse')
  assert.equal(hidden,'handoff')
  assert.equal(decide({kind:'rolled-back'}),'review-permission')
  assert.equal(decide({kind:'committed'}),'handoff')
  console.log(p.method,receipt.slice(0,8),visible,hidden)
}
