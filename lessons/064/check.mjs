import assert from 'node:assert/strict'
import { mkdirSync,writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { selectModel,build } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { peakBytes } from '../../scripts/peak.ts'
import { complete } from '../../src/model.ts'
import { properties } from '../../src/tokenizer.ts'
import { budget } from '../../src/inquiry-run.ts'
import { compare,rank } from './compare.ts'

mkdirSync('.local',{recursive:true})
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[]
  const model={mode:'qwen',invoke:async(messages,options)=>{
    const start=performance.now()
    const result=await complete(messages,options)
    calls.push({messages,result,ms:Math.round(performance.now()-start)})
    return result
  }}
  const rows=await compare(model)
  const ranking=rank(rows)
  const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
  const result={card,build,window,templateHash,readyMs,peak,budget,calls,rows,ranking}
  writeFileSync('.local/routes.json',JSON.stringify(result,null,2))
  console.table(rows.map(r=>({case:r.name,route:r.route,status:r.result.status,queries:r.queries,
    requests:r.requests,tokens:r.tokens,ms:r.ms,rawErrors:r.rawErrors.join(),badReport:r.badReport,pass:r.pass})))
  console.table(ranking)
  assert.ok(rows.every(r=>!r.badReport))
  assert.ok(ranking[0].eligible)
  assert.equal(calls.length,rows.reduce((s,r)=>s+r.requests,0))
  console.log('ROUTES PASS',rows.length,ranking[0].route,calls.length)
})
