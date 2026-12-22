import assert from 'node:assert/strict'
import { join } from 'node:path'
import { copyFileSync,mkdirSync,mkdtempSync,writeFileSync } from 'node:fs'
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
import { initChanges,propose,accept,differences,latest } from '../../src/wording.ts'
import { initSharing,deliver,recipients } from '../../src/sharing.ts'
import { applyCorrection,consistent,impact } from '../../src/correction.ts'
import { InvalidRequest,ReportDenied } from '../../src/errors.ts'
import { registerCorrection } from './sample.ts'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/correction-')
const seed=join(dir,'initial.sqlite')
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[],changes=[],controls=[]
  const model={mode:'qwen',invoke:async(messages,options)=>{
    const start=performance.now()
    const result=await complete(messages,options)
    calls.push({messages,result,ms:Math.round(performance.now()-start)})
    return result
  }}
  const encoder=await openEncoder()
  let id,before
  try {
    const db=openTeam(seed,openVectors)
    try {
      await prepareFiles(db,encoder.encode)
      initEditions(db)
      initSharing(db)
      initChanges(db)
      const {token}=login(db,{handle:'author'})
      const submit=taskService(db,model,encoder.encode)
      const task=await submit(token,'source',{project:'PAY',documents:['KEEP']})
      id=task.id
      before=freezeReport(db,token,id,{note:'依据本期事件、工单及所选资料整理。',risk:'晨会先复核。',plan:'留出五分钟讨论。'})
      assert.ok(consistent(db,before.item))
    } finally {db.close()}
  } finally {await encoder.close()}

  // 先关闭所有连接，再复制刚刚生成的库。每一轮从同一份 v4 开始。
  for(let i=0;i<5;i++) {
    const file=join(dir,'correct-'+i+'.sqlite')
    copyFileSync(seed,file)
    let db=openTeam(file)
    try {
      let {token}=login(db,{handle:'author'})
      registerCorrection(db)
      const plan=impact(db,token,id)
      assert.deepEqual(plan.changed,['summary','completed'])
      assert.throws(()=>applyCorrection(db,token,id,plan.base,['completed']),InvalidRequest)
      assert.deepEqual(latest(db,token,id),before)
      assert.throws(()=>deliver(db,token,id,{confirm:true,digest:before.digest,recipients}),ReportDenied)
      const mixed=structuredClone(plan.next)
      mixed.sections[0]=before.item.sections[0]
      assert.equal(consistent(db,mixed),false)
      const timing=i%2?'BEFORE':'AFTER'
      db.exec(`CREATE TEMP TRIGGER interrupt ${timing} INSERT ON editions
        WHEN NEW.version=5 BEGIN SELECT RAISE(ABORT,'中断'); END`)
      assert.throws(()=>applyCorrection(db,token,id,plan.base,plan.changed),/中断/)
      db.close()
      db=openTeam(file)
      token=login(db,{handle:'author'}).token
      assert.deepEqual(latest(db,token,id),before)
      const result=applyCorrection(db,token,id,plan.base,plan.changed)
      db.close()
      db=openTeam(file)
      token=login(db,{handle:'author'}).token
      const saved=latest(db,token,id)
      assert.deepEqual(saved,result)
      assert.ok(consistent(db,saved.item))
      assert.deepEqual(differences(before.item,saved.item),plan.changed)
      assert.match(saved.view.blocks[0].lines[0],/完成15项/)
      assert.match(saved.view.blocks[2].lines[0],/共15项/)
      assert.doesNotMatch(JSON.stringify(saved),/PREV|C52|上周/)
      assert.equal(db.prepare('SELECT count(*) n FROM deliveries').get().n,0)
      changes.push({i,timing,changed:plan.changed,after:saved})
    } finally {if(db.isOpen) db.close()}

    const control=join(dir,'wording-'+i+'.sqlite')
    copyFileSync(seed,control)
    const other=openTeam(control)
    try {
      const {token}=login(other,{handle:'author'})
      const trial=await propose(other,token,id,{block:'sources',digest:before.digest},model)
      const after=accept(other,token,id,{id:trial.id,confirm:true})
      assert.deepEqual(differences(before.item,after.item),['sources'])
      assert.ok(consistent(other,after.item))
      assert.deepEqual(after.view.references,before.view.references)
      controls.push({i,changed:trial.changed,after})
    } finally {other.close()}
  }
  const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
  const record={card,build,window,templateHash,readyMs,peak,calls,before,changes,controls}
  writeFileSync('.local/corrections.json',JSON.stringify(record,null,2))
  console.log('CORRECTION PASS',changes.length,controls.length,calls.length)
})
