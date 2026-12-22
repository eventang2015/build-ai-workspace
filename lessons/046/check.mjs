import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createReports, InvalidRequest, local } from '../../src/application.ts'
import { properties } from '../../src/tokenizer.ts'
import { selectModel, build } from '../../scripts/local.ts'
import { peakBytes } from '../../scripts/peak.ts'
import { withModel } from '../../scripts/session.ts'
import { author } from '../044/sample.ts'
import { setup, fixed } from './sample.mjs'
import { cli } from '../../workbench/main.mjs'
import { serve } from '../../workbench/api.mjs'

async function compare(engine) {
  const db=setup()
  const calls=[]
  const invoke=async(messages,options)=>{
    const start=performance.now()
    const result=await engine.invoke(messages,options)
    calls.push({messages,result,ms:Math.round(performance.now()-start)})
    return result
  }
  const generate=createReports(db,{mode:engine.mode,invoke}).bind(null,author)
  const api=await serve(generate)
  const post=(body,origin=api.origin)=>fetch(api.origin+'/api/reports',{
    method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)
  })
  try {
    await assert.rejects(cli(generate,['--project','OPS']),InvalidRequest)
    for(const body of [{project:'OPS'},{project:'PAY',user:'林'},{project:'PAY',first:'other'}]) {
      assert.equal((await post(body)).status,400)
    }
    assert.equal((await post({project:'PAY'},'http://example.invalid')).status,403)
    assert.equal(calls.length,0)
    const a=await cli(generate,['--project','PAY'])
    const response=await post({project:'PAY'})
    const b=await response.json()
    assert.equal(response.status,201,JSON.stringify(b))
    assert.equal(calls.length,6)
    assert.equal(new Set([a.taskId,a.draftId,b.taskId,b.draftId]).size,4)
    for(const report of [a,b]) {
      assert.equal(report.mode,engine.mode)
      assert.equal(report.count,12)
      assert.equal(report.snapshot,'C51')
      assert.deepEqual(report.sources,['D@1','KEEP@1','MIN@1','NOW@1','REQ@1','T17-E1@1'])
      assert.deepEqual(report.missing.map(r=>[r.file,r.status]),[['checklist.md','失败'],['scan.pdf','待处理']])
      assert.match(report.markdown,/阻塞[\s\S]*延期原因未核实[\s\S]*本周首次完成12项。/)
      assert.match(report.markdown,/3\/5（60%）/)
      assert.doesNotMatch(JSON.stringify(report),/完成数：2|QZ491|restricted-ledger|HIDDEN/)
    }
    assert.deepEqual(a.missing,b.missing)
    assert.deepEqual(a.preference,b.preference)
    if(engine.mode==='fixed') assert.equal(a.markdown,b.markdown)
    console.log('REPORTS PASS',engine.mode,b.count,b.sources.length,b.missing.length,calls.length)
    if(engine.mode==='fixed') {
      const once=await post({project:'PAY',first:'total'})
      const chosen=await once.json()
      assert.deepEqual(chosen.preference,{from:'本次',first:'total'})
      assert.match(chosen.markdown,/首次完成12项[\s\S]*阻塞/)
      const next=await (await post({project:'PAY'})).json()
      assert.deepEqual(next.preference,{from:'已保存',first:'risk'})
      assert.equal(next.markdown,b.markdown)
      console.log('ORDER PASS total risk')
    }
    return {a,b,calls:calls.slice(0,6)}
  } finally { await api.close();db.close() }
}

const args=process.argv.slice(2)
if(args.length && args.join(' ')!=='--fixed') throw Error('仅支持 --fixed')
const contract=await compare(fixed)
if(!args.length) {
  const card=selectModel()
  await withModel(card,async(readyMs,pid)=>{
    const {window,template}=await properties()
    const templateHash=createHash('sha256').update(template).digest('hex')
    const real=await compare(local)
    const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
    mkdirSync('.local',{recursive:true})
    writeFileSync('.local/reports.json',JSON.stringify({contract,card,build,readyMs,window,templateHash,real,peak},null,2))
  })
}
