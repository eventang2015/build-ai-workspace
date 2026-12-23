import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const doc=JSON.parse(readFileSync(process.argv.slice(2).find(x=>x!=='--check') ?? new URL('observed.json',import.meta.url),'utf8'))
const {rows}=doc.timeline??doc
const roots=rows.filter(r=>r.name==='handoff').reverse()
assert.equal(roots.length,2)
const names=['handoffSearch','handoffModel','handoffCheck']
for(const [i,root] of roots.entries()){
  const parts=rows.filter(p=>p.traceId===root.traceId && p.parent===root.spanId)
  assert.equal(parts.length,3,'不完整的课堂时间线')
  const view=names.map(name=>{
    const p=parts.find(row=>row.name===name)
    assert.ok(p && Number.isFinite(p.ms) && typeof p.failed==='boolean')
    assert.ok([null,0,1].includes(p.value))
    return {name,ms:p.ms,failed:p.failed,value:p.value}
  })
  console.log(i+1,JSON.stringify(view))
}
if(process.argv.includes('--check')){
  const {locate}=await import('./faults.mjs')
  const sample=[...roots,...rows.filter(p=>names.includes(p.name))]
  const result=locate(sample)
  assert.deepEqual(result.slice().sort(),['generation','retrieval'])
  const missing=locate(sample.filter(p=>p.name!=='handoffModel'))
  assert.deepEqual(missing,['incomplete','incomplete'])
  console.log('调查起点',result,'去掉模型段',missing)
}
