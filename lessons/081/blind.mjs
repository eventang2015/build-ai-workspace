import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const doc=JSON.parse(readFileSync(process.argv.slice(2).find(x=>x!=='--reveal') ?? new URL('observed.json',import.meta.url),'utf8'))
const {rows,before,after,inbox}=doc.proof??doc
const reveal=process.argv.includes('--reveal')
assert.equal(rows.length,9)
for(const [label,name] of [['甲','hybrid'],['乙','saga'],['丙','tcc']]){
  const group=rows.filter(r=>r.mode===name)
  assert.deepEqual(group.map(r=>r.fault).sort(),['before','none','notified'])
  const samples=group.map(r=>r.trace[0])
  const first=samples[0]
  for(const point of samples){
    assert.equal(point.phase,'before')
    assert.equal(point.read,first.read)
    assert.equal(point.notice,first.notice)
    assert.equal(point.read,name==='saga'?200:403)
    assert.equal(point.notice,name==='tcc'?0:null)
  }
  const ok=group.find(r=>r.fault==='none')
  assert.equal(ok.trace.find(p=>p.phase==='confirmed').read,200)
  console.log(label,reveal?name:'',first.read,first.notice,ok.operations)
}
assert.deepEqual([before.read,after.read,inbox],[200,403,403])
