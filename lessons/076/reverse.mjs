import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const doc=JSON.parse(readFileSync(process.argv[2] ?? new URL('observed.json',import.meta.url),'utf8'))
const {stages}=doc
const pick=mode=>stages.find(s=>s.mode===mode)
const {results,seen,current}=pick('reverse')
assert.deepEqual(results.map(r=>r.state),['applied','stale'])
assert.equal(new Set(results.map(r=>r.id)).size,2)
assert.equal(new Set(results.map(r=>r.receipt)).size,2)
assert.equal(seen.length,2)
let revision=0,writes=0
for(const [i,r] of results.entries()){
  const item=seen.find(s=>s.receipt===r.receipt)
  assert.ok(item)
  assert.equal(item.revision,2-i)
  const apply=item.revision>revision
  assert.equal(item.applied,Number(apply))
  if(apply){revision=item.revision; writes++}
  console.log(i+1,i+1,writes,revision,Number(revision===1))
}
assert.deepEqual(current,{revision,active:0,writes})
assert.equal(pick('drain').results[0].receipt,pick('after').results[0].receipt)
assert.deepEqual(pick('loop').current,{revision:2,active:0,writes:2})
console.log('REVERSE PASS 通知已核对，另查 HTTP 断言')
