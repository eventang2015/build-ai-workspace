import test from 'node:test'
import assert from 'node:assert/strict'
import { openTeam, login } from '../src/team.ts'
import { openVectors,fingerprint } from '../src/vector.ts'
import { prepareFiles } from '../src/selection.ts'
import { taskService } from '../src/tasks.ts'
import { freezeReport,initEditions,insertEdition,openEdition } from '../src/editions.ts'
import { deliver,initSharing,recipients,inspect } from '../src/sharing.ts'
import { impact,applyCorrection,consistent } from '../src/correction.ts'
import { latest,VersionConflict } from '../src/wording.ts'
import { permission } from '../src/snapshot.ts'
import { author } from '../lessons/044/sample.ts'
import { registerCorrection } from '../lessons/054/sample.ts'
import { InvalidRequest,ReportDenied } from '../src/errors.ts'

const encode=async()=>({model:fingerprint,values:Float32Array.from({length:512},(_,i)=>Number(!i))})

async function setup(t:{after:(done:()=>void)=>void},correct=true) {
  const db=openTeam(':memory:',openVectors)
  t.after(()=>db.close())
  initEditions(db)
  initSharing(db)
  await prepareFiles(db,encode)
  const {token}=login(db,{handle:'author'})
  const submit=taskService(db,{mode:'fixed',invoke:async(_,{schema})=>({
    content:schema?'{"done":2,"blocked":["PAY-103"]}':'本周首次完成12项。',usage:null,finish:'fixed'
  })},encode)
  const {id}=await submit(token,'fix',{project:'PAY',documents:['KEEP']})
  const before=freezeReport(db,token,id,{note:'依据本期材料。',risk:'交班前再核对。'})
  if(correct) registerCorrection(db)
  return {db,token,id,before,submit}
}

test('054 只有两段同时确认才保存，旧确认不能继续发放，不能混入上期',async t=>{
  const {db,token,id,before}=await setup(t)
  assert.throws(()=>deliver(db,token,id,{recipients,confirm:true,digest:before.digest}),ReportDenied)
  const {base,changed,next}=impact(db,token,id)
  assert.deepEqual(changed,['summary','completed'])
  assert.throws(()=>applyCorrection(db,token,id,base,['completed']),InvalidRequest)
  assert.throws(()=>applyCorrection(db,token,id,'old',changed),VersionConflict)
  assert.equal(latest(db,token,id).digest,base)
  const after=applyCorrection(db,token,id,base,changed)
  assert.deepEqual(after.item,next)
  assert.equal(after.item.snapshot,'C51-R1')
  assert.doesNotMatch(JSON.stringify(after),/PREV|C52|上周/)
  assert.deepEqual(after.item.sections[1],before.item.sections[1])
  assert.ok(consistent(db,after.item))
  const mixed={...next,sections:[before.item.sections[0],...next.sections.slice(1)]}
  assert.ok(!consistent(db,mixed))
  assert.throws(()=>applyCorrection(db,token,id,base,changed),VersionConflict)
  permission(db,author,'NOW',2,false)
  assert.throws(()=>latest(db,token,id),ReportDenied)
})

test('054 保存新版本后事务报错，整份回滚，两处均保持原数',async t=>{
  const {db,token,id,before}=await setup(t)
  const plan=impact(db,token,id)
  db.exec(`CREATE TRIGGER interrupt AFTER INSERT ON editions WHEN NEW.version=5
    BEGIN SELECT RAISE(ABORT,'写入中断'); END`)
  assert.throws(()=>applyCorrection(db,token,id,plan.base,plan.changed),/写入中断/)
  assert.deepEqual(latest(db,token,id),before)
})

test('054 新任务的摘要与清单冲突，即使六人能读全部依据也没有回执',async t=>{
  const {db,token,before,submit}=await setup(t,false)
  const task=await submit(token,'inconsistent',{project:'PAY',documents:['KEEP']})
  assert.ok(task.draft)
  const mixed=structuredClone(before.item)
  mixed.task=task.id
  mixed.draft=task.draft.draftId
  mixed.sections[2].facts[0].text=mixed.sections[2].facts[0].text.replace('共12项','共15项')+'、T15、T16、T18'
  insertEdition(db,mixed)
  const {digest}=openEdition(db,token,task.id,4)
  const plan=inspect(db,token,task.id)
  assert.deepEqual(plan.missing,[])
  assert.equal(plan.action,'stop')
  assert.throws(()=>deliver(db,token,task.id,{digest,recipients,confirm:true}),ReportDenied)
  assert.equal(db.prepare('SELECT count(*) n FROM deliveries').get()?.n,0)
  assert.equal(db.prepare('SELECT count(*) n FROM inbox').get()?.n,0)
})
