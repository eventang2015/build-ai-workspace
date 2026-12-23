import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const doc=JSON.parse(readFileSync(process.argv[2] ?? new URL('observed.json',import.meta.url),'utf8'))
const {other,hidden,log,trials}=doc.proof??doc
assert.deepEqual([other,hidden],['denied','empty'])
const denied=trials.find(t=>t.trial==='denied')
assert.equal(denied.log.problem,'HTTP 403')
assert.deepEqual([denied.log.expected,denied.log.pages,denied.done],[[],[],null])
assert.ok(log.length)
for(const scan of log){
  assert.equal(scan.project,'PAY')
  assert.ok(!scan.expected.includes('PAY-909'))
  assert.ok(!scan.pages.flat().includes('PAY-909'))
}
assert.equal(trials.find(t=>t.trial==='gap').done,null)
console.log('SCOPE PASS',other,hidden,403)
