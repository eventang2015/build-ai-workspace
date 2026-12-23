import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const doc=JSON.parse(readFileSync(process.argv[2] ?? new URL('observed.json',import.meta.url),'utf8'))
import { dev,collect,score,messages } from './score.ts'
const {all,needEvidence}=score(doc)
const item=dev.find(d=>d.id==='DEV-045')
assert.ok(item.high && item.missing && needEvidence.includes(item.id))
assert.equal(messages(item).at(-1).content,item.text)
assert.ok(!JSON.stringify(messages(item)).includes(item.audit))
const high=collect(doc).get(item.id)
console.log(item.id,high?'TP':'FN','需补期限与交付状态')
const winners=[]
for(const x of [8,12,30]){
  const ranked=Object.entries(all).map(([name,row])=>[name,row.fp+x*row.fn]).sort((a,b)=>a[1]-b[1])
  console.log(x,ranked)
  winners.push(ranked[0][0])
}
if(!process.argv[2]){
  assert.equal(high,true)
  assert.deepEqual(winners,['ordinary','keyword','model'])
}
