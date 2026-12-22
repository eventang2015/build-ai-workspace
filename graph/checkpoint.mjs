import { execFileSync } from 'node:child_process'
import '../framework/offline.ts'
import { steps } from './steps.ts'
import { graph } from './loop.ts'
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
const dir=mkdtempSync('.local/checkpoint-')
const seed=join(dir,'desk.sqlite')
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
      db.exec("INSERT INTO accounts VALUES('ops-reviewer','他组成员'); INSERT INTO memberships VALUES('他组成员','OPS')")
      for(const mode of ['memory','sqlite']) {
        const result=await Promise.all([0,1].map(i=>graph({
          key:mode+'-'+i,documents:i===0?['MIN']:['REQ','MIN']
        },operations)))
        for(const item of result) {
          assert.equal(status(db,item.task)?.stage,'resubmitted')
          paths.push(item)
        }
      }
      assert.equal(calls.length,8)
    } finally {db.close()}
  } finally {await encoder.close()}
  const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
  const runs=[]
  const run=(mode,step)=>JSON.parse(execFileSync(process.execPath,
    ['graph/restart.ts',dir,mode,step],{encoding:'utf8',windowsHide:true}))
  for(const mode of ['memory','sqlite']) {
    const first=run(mode,'begin')
    const second=run(mode,'resume')
    assert.deepEqual(first.ids,second.ids)
    runs.push({mode,first,second})
  }
  const db=openTeam(seed)
  try {
    assert.equal(db.prepare('SELECT count(*) n FROM approvals').get().n,1)
    assert.equal(db.prepare('SELECT count(*) n FROM deliveries').get().n,0)
    assert.equal(db.prepare('SELECT count(*) n FROM editions').get().n,8)
    assert.equal(db.prepare("SELECT count(*) n FROM review_flow WHERE stage='resubmitted'").get().n,3)
  } finally {db.close()}
  const result={card,build,window,templateHash,readyMs,peak,calls,paths,runs}
  writeFileSync('.local/checkpoint.json',JSON.stringify(result,null,2))
  console.log('CHECKPOINT PASS',paths.length,calls.length,runs.filter(r=>r.second.approved).length)
})
