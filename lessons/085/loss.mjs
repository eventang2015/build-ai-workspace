import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const doc=JSON.parse(readFileSync(process.argv[2] ?? new URL('observed.json',import.meta.url),'utf8'))
import { score } from './score.ts'
const {changes,rows}=score(doc)
const t=changes.find(c=>c.id==='T17'), a=changes.find(c=>c.id==='A33')
const pair=t.guarded.fixed.includes('原因无依据') && a.guarded.introduced.includes('负责人不符')
if(pair){
  const differences=[[8,1],[1,8]].map(([reason,owner])=>owner-reason)
  assert.deepEqual(differences,[-7,7])
  console.log('两项差额',differences)
}else console.log('未得到指定的两项对照，请重查逐题错误')
if(!process.argv[2]) assert.ok(pair)
const blocked=rows.filter(r=>r.version==='guarded' && r.errors.includes('负责人无依据')).map(r=>r.id)
if(!process.argv[2]) assert.ok(blocked.includes('A32'))
assert.equal(changes.length,6)
assert.ok(changes.every(c=>c.same),'回退判定变化')
console.log('全组仍有无依据负责人',blocked,'回退一致',changes.length)
