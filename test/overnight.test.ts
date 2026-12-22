import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewSample as setup } from '../lessons/075/sample.ts'
import { advance,status } from '../src/workflow.ts'
import { waitingForReview } from '../src/desk-flow.ts'
import { initWorkflow } from '../src/workflow-state.ts'
import { VersionConflict } from '../src/wording.ts'
import { recipients } from '../src/sharing.ts'
import { permission } from '../src/snapshot.ts'

test('075 恢复要重验转交和权限，缺少等待记录不能批准',async t=>{
  const {db,a,b,id,start}=await setup(t)
  const event={version:4,digest:start.digest}
  advance(db,a,id,{...event,id:'submit',action:'submit'},()=>50)
  assert.equal(waitingForReview(db,b,()=>100)[0].elapsed,50)
  permission(db,{user:'陈',project:'PAY'},'KEEP',1,false)
  assert.deepEqual(waitingForReview(db,b,()=>100),[])
  permission(db,{user:'陈',project:'PAY'},'KEEP',1,true)
  db.exec('DELETE FROM approval_waits')
  initWorkflow(db)
  assert.throws(()=>waitingForReview(db,b),VersionConflict)
  assert.throws(()=>advance(db,b,id,{...event,id:'ok',action:'approve',confirm:true,recipients}),VersionConflict)
  assert.equal(db.prepare('SELECT count(*) n FROM approvals').get()?.n,0)
  assert.equal(status(db,id)?.stage,'pending')
})

test('075 重新投递不重置起始时刻，迁移旧等待不虚构时长，取消关闭等待',async t=>{
  const {db,a,b,id,start}=await setup(t)
  const event={version:4,digest:start.digest,id:'open',action:'submit'} as const
  advance(db,a,id,event,()=>50)
  advance(db,a,id,event,()=>100)
  assert.equal(waitingForReview(db,b,()=>150)[0].elapsed,100)
  db.exec('DROP TABLE approval_waits')
  initWorkflow(db)
  assert.equal(waitingForReview(db,b,()=>200)[0].elapsed,null)
  advance(db,a,id,{...event,id:'cancel',action:'cancel'},()=>250)
  assert.deepEqual(waitingForReview(db,b),[])
  assert.equal(db.prepare('SELECT outcome FROM approval_waits').get()?.outcome,'cancelled')
})
