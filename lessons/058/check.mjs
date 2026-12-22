import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdirSync,mkdtempSync,writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { selectModel,build } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { peakBytes } from '../../scripts/peak.ts'
import { openEncoder } from '../../encoder/runtime.mjs'
import { complete } from '../../src/model.ts'
import { properties } from '../../src/tokenizer.ts'
import { openVectors } from '../../src/vector.ts'
import { prepareFiles } from '../../src/selection.ts'
import { openTeam, login } from '../../src/team.ts'
import { taskService } from '../../src/tasks.ts'
import { initEditions,freezeReport } from '../../src/editions.ts'
import { initChanges } from '../../src/wording.ts'
import { initSharing,recipients } from '../../src/sharing.ts'
import { advance } from '../../src/workflow.ts'
import { InvalidRequest } from '../../src/errors.ts'
import { execFileSync } from 'node:child_process'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/flow-')
const seed=join(dir,'initial.sqlite')
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[],paths=[]
  const model={mode:'qwen',invoke:async(messages,options)=>{
    const start=performance.now()
    const result=await complete(messages,options)
    calls.push({messages,result,ms:Math.round(performance.now()-start)})
    return result
  }}
  const encoder=await openEncoder()
  try {
    const db=openTeam(seed,openVectors)
    try {
      await prepareFiles(db,encoder.encode)
      initEditions(db)
      initSharing(db)
      initChanges(db)
      const {token}=login(db,{handle:'author'})
      const submit=taskService(db,model,encoder.encode)
      const other=login(db,{handle:'member'}).token
      for(const route of ['direct','return','cancel']) {
        const task=await submit(token,route,{project:'PAY',documents:['KEEP']})
        const frozen=freezeReport(db,token,task.id,{note:'采用本期事件、工单和所选资料。'})
        const trace=['generated']
        let base={version:4,digest:frozen.digest}
        function step(who,id,action,extra={}) {
          const next=advance(db,who,task.id,{...base,id,action,...extra})
          trace.push(next.stage)
          base={version:next.version,digest:next.digest}
        }
        step(token,'begin','submit')
        if(route==='return') {
          step(other,'back','return',{reason:'请补交付约定的纪要原句'})
          step(token,'proof','supply',{document:'MIN'})
        }
        const approval={confirm:true,recipients}
        if(route==='cancel') {
          step(token,'stop','cancel')
          assert.throws(()=>step(other,'pass','approve',approval),InvalidRequest)
        } else step(other,'pass','approve',approval)
        paths.push({route,task:task.id,trace})
      }
      assert.equal(calls.length,6)
    } finally {db.close()}
  } finally {await encoder.close()}
  const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
  const run=()=>JSON.parse(execFileSync(process.execPath,['lessons/058/replay.ts',seed],{encoding:'utf8',windowsHide:true}))
  const first=run(),second=run()
  assert.notEqual(first.pid,process.pid)
  assert.deepEqual(first.results,second.results)
  assert.deepEqual(first.results.map(r=>r.trace),paths.map(r=>r.trace))
  assert.deepEqual(first.results.map(r=>r.versions),[1,2,1])
  assert.deepEqual(first.results.map(r=>r.approvals),[1,1,0])
  const record={card,build,window,templateHash,readyMs,peak,calls,paths,parent:process.pid,first,second}
  writeFileSync('.local/flow.json',JSON.stringify(record,null,2))
  console.log('FLOW PASS',paths.length,calls.length,first.results.map(r=>r.versions).join(','))
})
