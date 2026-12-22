import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { grade,rank } from './compare.ts'
import { samples } from '../063/sample.ts'

const {rows,ranking}=JSON.parse(readFileSync(new URL('./observed.json',import.meta.url),'utf8'))
const inputs=samples()
for(const r of rows) {
  const id=createHash('sha256').update(JSON.stringify(inputs[r.name])).digest('hex')
  assert.equal(r.fingerprint,id)
  assert.equal(r.requests,r.calls.length)
  assert.equal(r.queries,r.tools.length)
  assert.equal(r.tokens,r.calls.reduce((n,c)=>n+c.input+c.output,0))
  const {pass,rawErrors,badReport}=r
  assert.deepEqual(grade(r.name,r.result,r.calls),{pass,rawErrors,badReport})
}
assert.deepEqual(rank(rows),ranking)
console.table(ranking)
console.log('RESCORE PASS',rows.length)
