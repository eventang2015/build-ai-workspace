import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewSample as setup } from '../lessons/075/sample.ts'
import { initSends,schedule,runNext } from '../lessons/077/send.ts'
import { advance } from '../src/workflow.ts'
import { recipients } from '../src/sharing.ts'
import { permission } from '../src/snapshot.ts'
import { ReportDenied } from '../src/errors.ts'

async function sample(t:{after:(f:()=>void)=>void}) {
  const {db,a,b,id,start}=await setup(t)
  initSends(db)
  const send={confirm:true as const,recipients,digest:start.digest}
  advance(db,a,id,{id:'request',action:'submit',version:4,digest:send.digest})
  const approve=()=>advance(db,b,id,{...send,id:'approve',action:'approve',version:4})
  return {db,a,b,id,send,approve}
}

test('077 未审批、未确认、名单或摘要变化不能排队，复投同一业务键只产生一项',async t=>{
  const {db,a,b,id,send,approve}=await sample(t)
  assert.throws(()=>schedule(db,a,id,4,send),ReportDenied)
  approve()
  for(const changes of [{confirm:false},{recipients:['陈']},{digest:'changed'}])
    assert.throws(()=>schedule(db,a,id,4,{...send,...changes}),ReportDenied)
  assert.equal(db.prepare('SELECT count(*) n FROM send_queue').get()?.n,0)
  assert.equal(schedule(db,a,id,4,send),schedule(db,a,id,4,send))
  assert.equal(runNext(db,b),undefined)
  assert.equal(db.prepare('SELECT count(*) n FROM send_queue').get()?.n,1)
  assert.equal(db.prepare('SELECT count(*) n FROM deliveries').get()?.n,0)
})

test('077 入队后失去来源许可时停止执行，不能凭队列里的旧批准交付',async t=>{
  const {db,a,id,send,approve}=await sample(t)
  approve()
  schedule(db,a,id,4,send)
  permission(db,{user:'陈',project:'PAY'},'KEEP',1,false)
  assert.throws(()=>runNext(db,a),ReportDenied)
  assert.equal(db.prepare('SELECT receipt FROM send_queue').get()?.receipt,null)
  assert.equal(db.prepare('SELECT count(*) n FROM deliveries').get()?.n,0)
  assert.equal(db.prepare('SELECT count(*) n FROM delivery_outbox').get()?.n,0)
})
