import test from 'node:test'
import assert from 'node:assert/strict'
import { composeReading } from '../src/reading.ts'
import { initQueue,enqueue,take,settle,readings,renew,LostLease } from '../src/reading-queue.ts'
import { readingSample } from '../lessons/071/sample.ts'

async function setup(t:{after:(fn:()=>void)=>void}) {
  const r=await readingSample(t)
  initQueue(r.db)
  return r
}

test('073 正常续期，临界点无法续期或提交，同名执行者旧序号仍会被拒',async t=>{
  const {db,delivery,b}=await setup(t)
  const {id}=enqueue(db,b,{delivery})
  const first=take(db,'W',100,()=>100)!
  assert.equal(renew(db,first,100,()=>150),true)
  assert.equal(take(db,'W',100,()=>201),undefined)
  const body=composeReading(db,id)
  assert.equal(renew(db,first,100,()=>250),false)
  assert.throws(()=>settle(db,first,body,()=>250),LostLease)
  const second=take(db,'W',100,()=>250)!
  assert.equal(second.attempt,2)
  assert.equal(renew(db,first,100,()=>251),false)
  assert.throws(()=>settle(db,first,body,()=>251),LostLease)
  const receipt=settle(db,second,body,()=>252)
  assert.throws(()=>settle(db,first,body,()=>253),LostLease)
  assert.equal(readings(db,b)[0].receipt,receipt)
  assert.equal(db.prepare('SELECT count(*) n FROM reading_history').get()?.n,1)
})

test('073 接管后的错误正文不会吞掉执行权，多次失联也只有一份成果',async t=>{
  const {db,delivery,b}=await setup(t)
  const {id}=enqueue(db,b,{delivery})
  assert.equal(take(db,'A',100,()=>0)?.attempt,1)
  const second=take(db,'B',100,()=>100)!
  assert.throws(()=>settle(db,second,'错误',()=>110),/原周报不符/)
  assert.equal(renew(db,second,100,()=>120),true)
  const third=take(db,'C',100,()=>230)!
  assert.equal(third.attempt,3)
  settle(db,third,composeReading(db,id),()=>240)
  assert.equal(db.prepare('SELECT count(*) n FROM reading_results').get()?.n,1)
  assert.equal(db.prepare('SELECT count(*) n FROM reading_history').get()?.n,2)
})
