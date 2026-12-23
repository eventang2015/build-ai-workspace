import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const doc=JSON.parse(readFileSync(process.argv[2] ?? new URL('observed.json',import.meta.url),'utf8'))
const proof=doc.proof??doc
const tickets=JSON.parse(readFileSync(new URL('../000/pay.json',import.meta.url),'utf8'))
const blocked=tickets.filter(t=>t.status==='阻塞').map(t=>t.id)
const done=tickets.filter(t=>t.status==='已完成').length
function verify(p){
  assert.equal(p.codeEnabled,false)
  assert.ok(p.startup>0,'观察器缺少正对照')
  assert.deepEqual([p.rejected,p.during,p.guest,p.changed,p.revoked],[6,0,'拒绝','拒绝','拒绝'])
  assert.deepEqual(p.afterDenials,{processes:0,files:[]})
  assert.deepEqual(p.reports.map(r=>[r.intent,r.delivered.operation,r.file,r.delivered.data]),[
    ['统计状态','统计状态','summary.json',{done,blocked:blocked.length}],
    ['列出阻塞','列出阻塞','blocked.json',blocked]])
}
verify(proof)
assert.throws(()=>verify({...proof,startup:0}),/正对照/)
const extra=structuredClone(proof)
extra.reports[0].delivered.data.blockedIds=blocked
assert.throws(()=>verify(extra),assert.AssertionError)
console.log('BOUND PASS',proof.rejected,proof.during,proof.reports.length)
