import '../framework/offline.ts'
import { steps,hand } from './steps.ts'
import { graph } from './loop.ts'
import { latest } from '../src/wording.ts'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdirSync,mkdtempSync,writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { selectModel,build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { peakBytes } from '../scripts/peak.ts'
import { openEncoder } from '../encoder/runtime.mjs'
import { complete } from '../src/model.ts'
import { properties } from '../src/tokenizer.ts'
import { openVectors } from '../src/vector.ts'
import { prepareFiles } from '../src/selection.ts'
import { openTeam, login } from '../src/team.ts'
import { taskService } from '../src/tasks.ts'
import { initEditions } from '../src/editions.ts'
import { initChanges } from '../src/wording.ts'
import { initSharing } from '../src/sharing.ts'
import { status } from '../src/workflow.ts'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/loop-')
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
      const operations=steps({db,submit,author:token,reviewer:other})
      for(const documents of [['MIN'],['REQ','MIN'],['REQ','KEEP','MIN']]) {
        const pair=[]
        for(const run of [hand,graph]) {
          const key=(run===hand?'hand':'graph')+'-'+documents.join('-')
          const start=performance.now()
          const state=await run({key,documents},operations)
          const ms=Math.round(performance.now()-start)
          const {view,item}=latest(db,token,state.task)
          const stage=status(db,state.task)?.stage
          const candidates=documents.slice(0,2)
          const found=candidates.includes('MIN')
          assert.equal(state.result,found?'review':'human')
          assert.equal(stage,found?'resubmitted':'returned')
          assert.equal(item.version,found?5:4)
          assert.deepEqual(state.attempts.map(s=>s.id),candidates)
          assert.equal(state.trace.filter(n=>n==='search').length,candidates.length)
          assert.equal(state.trace.at(-1),found?'attach':'handoff')
          assert.match(JSON.stringify(view.blocks),/本周首次完成12项/)
          assert.match(JSON.stringify(view.blocks),/延期原因未核实/)
          assert.equal(JSON.stringify(view.blocks).includes('测试组须在12月22日前'),found)
          const comparable={stage,attempts:state.attempts,proof:state.proof,trace:state.trace,
            result:state.result,blocks:view.blocks,references:view.references}
          pair.push(comparable)
          paths.push({key,task:state.task,ms,...comparable})
        }
        assert.deepEqual(pair[0],pair[1])
      }
      assert.equal(db.prepare('SELECT count(*) n FROM approvals').get().n,0)
      assert.equal(db.prepare('SELECT count(*) n FROM deliveries').get().n,0)
      assert.equal(calls.length,12)
    } finally {db.close()}
  } finally {await encoder.close()}
  const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
  writeFileSync('.local/loop.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,paths},null,2))
  for(const p of paths) console.log(p.key,p.trace.join(' → '),p.stage)
  console.log('LOOP PASS',paths.length,calls.length)
})
