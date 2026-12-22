import assert from 'node:assert/strict'
import { mkdirSync,writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { selectModel,build } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { peakBytes } from '../../scripts/peak.ts'
import { complete } from '../../src/model.ts'
import { properties } from '../../src/tokenizer.ts'
import { runContext,budget } from '../../src/inquiry-run.ts'
import { samples } from './sample.ts'
import { verifyDraft } from '../../src/risk-case.ts'
import { multi,inspectDraft } from './roles.ts'

mkdirSync('.local',{recursive:true})
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[],runs=[]
  const model={mode:'qwen',invoke:async(messages,options)=>{
    const start=performance.now()
    const result=await complete(messages,options)
    calls.push({messages,result,ms:Math.round(performance.now()-start)})
    return result
  }}
  const packets=samples()
  for(const [name,packet] of Object.entries({...packets,timeout:packets.complete})) {
    const run=runContext(packet,model)
    const start=performance.now()
    const result=await multi(run,name==='timeout')
    const ms=Math.round(performance.now()-start)
    runs.push({name,result,ms,usage:run.usage(),tools:run.tools,calls:run.calls})
    console.log(name,result.status,ms,run.usage(),run.calls.map(c=>[c.role,c.raw]))
  }
  const negatives=[]
  for(const draft of [{count:11,owner:'测试组',reason:'未核实'},{count:12,owner:'产品组',reason:'未核实'}]) {
    const run=runContext(packets.complete,model)
    const review=await inspectDraft(run.ask,packets.complete,draft)
    const valid=verifyDraft(packets.complete,draft)
    assert.equal(valid,false)
    negatives.push({draft,review,valid,calls:run.calls})
  }
  const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
  writeFileSync('.local/roles.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,budget,calls,runs,negatives},null,2))
  assert.deepEqual(runs.map(r=>r.result.status),['review','missing','conflict','timeout'])
  assert.equal(runs[0].result.report.sources.length,4)
  assert.equal(runs[2].result.conflicts[0].field,'asOf')
  assert.ok(!('numbers' in runs[3].result))
  for(const [i,run] of runs.entries()) {
    assert.deepEqual(run.tools.map(t=>t.source),i===3?['risk']:['risk','numbers'])
    assert.doesNotMatch(JSON.stringify(run.calls[0].messages),/首次完成|NOW/)
    if(i!==3) assert.doesNotMatch(JSON.stringify(run.calls[1].messages),/PAY-103|交样/)
    if(i) assert.ok(!('report' in run.result))
  }
  assert.equal(calls.length,11)
  console.log('ROLES PASS',runs.length,calls.length,runs.map(r=>r.result.status).join(','))
})
