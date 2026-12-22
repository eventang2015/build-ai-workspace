import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { samples } from './sample.ts'
import { verifyDraft,renderRisk } from '../../src/risk-case.ts'

const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'))
const trials=read('trials.json')
const {runs,negatives}=read('observed.json')
const {complete}=samples()
assert.deepEqual(trials.map(t=>t.runs[0].where),['branches','branches','review'])
for(const r of [...trials.flatMap(t=>t.runs),...runs])
  assert.equal(r.usage,r.calls.reduce((sum,c)=>sum+c.input+c.output,0))
const first=runs[0].result
assert.deepEqual(first.report,renderRisk(complete,first.draft))
assert.deepEqual(runs.map(r=>r.result.status),['review','missing','conflict','timeout'])
for(const n of negatives) {
  assert.deepEqual(n.review,JSON.parse(n.calls[0].raw))
  assert.equal(verifyDraft(complete,n.draft),false)
}
assert.deepEqual(negatives.map(n=>n.review.accept),[false,true])
console.log('ROLES REPLAY PASS',trials.length,negatives.length)
