import '../framework/offline.ts'
import { MemorySaver } from '@langchain/langgraph'
import { DatabaseSync } from 'node:sqlite'
import { SQLiteSaver } from './sqlite.ts'
import { identify,key,waiting } from './wait.ts'
import { steps,hand } from './steps.ts'
import { status } from '../src/workflow.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { openTeam,login } from '../src/team.ts'
import { initEditions } from '../src/editions.ts'
import { initSharing } from '../src/sharing.ts'
import { initChanges,VersionConflict } from '../src/wording.ts'
import { taskService } from '../src/tasks.ts'
import { ReportDenied,InvalidRequest } from '../src/errors.ts'
import { permission } from '../src/snapshot.ts'
import { prepareFiles } from '../src/selection.ts'
import { openVectors,fingerprint } from '../src/vector.ts'

const encode=async()=>({model:fingerprint,values:Float32Array.from({length:512},(_,i)=>Number(!i))})

async function setup(t:{after:(f:()=>void)=>void}) {
  const db=openTeam(':memory:',openVectors)
  t.after(()=>db.close())
  initEditions(db)
  initChanges(db)
  initSharing(db)
  await prepareFiles(db,encode)
  const [a,b]=['author','member'].map(handle=>login(db,{handle}).token)
  const submit=taskService(db,{mode:'fixed',invoke:async(_,{schema})=>({
    content:schema?'{"done":2,"blocked":["PAY-103"]}':'本周首次完成12项。',usage:null,finish:'fixed'
  })},encode)
  return {db,author:a,reviewer:b,submit}
}

test('060 重建检查点对象后仅 SQLite 保留等待，拒绝越权恢复和重复同意',async t=>{
  const env=await setup(t)
  const {db,reviewer}=env
  const state=await hand({key:'rehydrate',documents:['MIN']},steps(env))
  const work=identify(db,reviewer,'PAY',state.task)
  const file=new DatabaseSync(':memory:')
  t.after(()=>file.close())
  const open=()=>waiting(db,reviewer,work,new SQLiteSaver(file,key(work)))
  await open().begin()
  assert.equal(await open().pending(),true)
  const empty=waiting(db,reviewer,work,new MemorySaver())
  assert.equal(await empty.pending(),false)
  await assert.rejects(empty.resume(true),InvalidRequest)
  await assert.rejects(open().resume(false),InvalidRequest)
  assert.throws(()=>identify(db,reviewer,'OPS',state.task),ReportDenied)
  const approval=await open().resume(true)
  assert.ok(approval)
  assert.equal(status(db,state.task)?.approval,approval)
  assert.throws(()=>open(),VersionConflict)
  assert.equal(db.prepare('SELECT count(*) n FROM approvals').get()?.n,1)
})

test('060 撤回来源权限后无权继续，未写入业务确认',async t=>{
  const env=await setup(t)
  const {db,reviewer}=env
  const state=await hand({key:'denied',documents:['MIN']},steps(env))
  const work=identify(db,reviewer,'PAY',state.task)
  const pending=waiting(db,reviewer,work,new MemorySaver())
  await pending.begin()
  permission(db,{user:'陈',project:'PAY'},'MIN',1,false)
  await assert.rejects(pending.resume(true),ReportDenied)
  assert.equal(status(db,state.task)?.stage,'resubmitted')
  assert.equal(db.prepare('SELECT count(*) n FROM approvals').get()?.n,0)
})

test('060 同线程旧实例写入冲突不会覆盖新版，拒绝跨线程写入',async t=>{
  const file=new DatabaseSync(':memory:')
  t.after(()=>file.close())
  const first=new SQLiteSaver(file,'PAY/demo')
  await first.deleteThread('PAY/demo')
  const second=new SQLiteSaver(file,'PAY/demo')
  const snapshot=()=>file.prepare('SELECT revision,payload FROM graph_threads WHERE id=?').get('PAY/demo')
  await first.deleteThread('PAY/demo')
  const after=snapshot()
  assert.equal(after?.revision,2)
  await assert.rejects(second.deleteThread('PAY/demo'),/另一个实例更新/)
  await assert.rejects(first.deleteThread('OPS/demo'),/线程不匹配/)
  assert.deepEqual(snapshot(),after)
})
