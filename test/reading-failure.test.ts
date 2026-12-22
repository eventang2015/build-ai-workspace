import test from 'node:test'
import assert from 'node:assert/strict'
import { recordFailure,cancelMine,releaseHeld,TemporaryTimeout } from '../src/reading-failure.ts'
import { MissingTask } from '../src/team.ts'
import { composeReading } from '../src/reading.ts'
import { initQueue,enqueue,take,settle,readings,LostLease } from '../src/reading-queue.ts'
import { readingSample } from '../lessons/071/sample.ts'

async function setup(t:{after:(fn:()=>void)=>void}) {
  const r=await readingSample(t)
  initQueue(r.db)
  return r
}

test('074 只允许到期重试，提前重提不加速，达到三次上限后等人工操作',async t=>{
  const {db,delivery,b}=await setup(t)
  const {id}=enqueue(db,b,{delivery})
  const timeout=new TemporaryTimeout()
  const first=take(db,'A',3000,()=>0)!
  assert.equal(recordFailure(db,first,timeout,()=>1),'retry')
  assert.equal(enqueue(db,b,{delivery}).id,id)
  assert.equal(take(db,'A',3000,()=>500),undefined)
  const second=take(db,'A',3000,()=>501)!
  assert.equal(second.attempt,2)
  recordFailure(db,second,timeout,()=>502)
  assert.equal(take(db,'B',3000,()=>1501),undefined)
  const third=take(db,'B',3000,()=>1502)!
  assert.equal(recordFailure(db,third,timeout,()=>1503),'manual')
  assert.equal(take(db,'B'),undefined)
  releaseHeld(db,id)
  assert.throws(()=>releaseHeld(db,id),/待接管/)
  const fourth=take(db,'B')!
  assert.equal(fourth.attempt,4)
  settle(db,fourth,composeReading(db,id))
  assert.throws(()=>cancelMine(db,b,id),/不能取消/)
  assert.equal(readings(db,b)[0].state,'complete')
})

test('074 非本人不能取消，旧提交无效，重复请求不恢复或重复记账',async t=>{
  const {db,delivery,b,c}=await setup(t)
  const {id}=enqueue(db,b,{delivery})
  const active=take(db,'A')!
  const text=composeReading(db,id)
  assert.throws(()=>cancelMine(db,c,id),MissingTask)
  cancelMine(db,b,id)
  cancelMine(db,b,id)
  assert.throws(()=>settle(db,active,text),LostLease)
  assert.equal(enqueue(db,b,{delivery}).id,id)
  assert.equal(take(db,'B'),undefined)
  assert.equal(readings(db,b)[0].state,'cancelled')
  assert.equal(readings(db,b)[0].history.length,1)
  const other=enqueue(db,c,{delivery}).id
  cancelMine(db,c,other)
  enqueue(db,c,{delivery})
  assert.equal(take(db,'A'),undefined)
})

test('074 未分类错误不自动重试，历史任务可按原键查证',async t=>{
  const {db,delivery,b}=await setup(t)
  const {id}=enqueue(db,b,{delivery})
  const active=take(db,'A')!
  assert.equal(recordFailure(db,active,Error('未知故障')),'manual')
  assert.equal(take(db,'B'),undefined)
  assert.equal(readings(db,b)[0].id,id)
})
