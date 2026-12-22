import test from 'node:test'
import assert from 'node:assert/strict'
import { permission } from '../src/snapshot.ts'
import { ReportDenied } from '../src/errors.ts'
import { composeReading } from '../src/reading.ts'
import { initQueue,enqueue,take,settle,readings } from '../src/reading-queue.ts'
import { readingSample } from '../lessons/071/sample.ts'

async function setup(t:{after:(fn:()=>void)=>void}) {
  const r=await readingSample(t)
  initQueue(r.db)
  return r
}

test('072 两槽领取，第三人等待，重复投递不增加工作量',async t=>{
  const {db,delivery,b,c,d}=await setup(t)
  const ids=[b,c,d].map(token=>enqueue(db,token,{delivery}).id)
  assert.equal(enqueue(db,b,{delivery}).id,ids[0])
  assert.equal(db.prepare('SELECT count(*) n FROM reading_queue').get()?.n,3)
  const first=take(db,'A')!
  assert.equal(first.id,ids[0])
  assert.equal(take(db,'B')?.id,ids[1])
  assert.equal(take(db,'C'),undefined)
  assert.equal(readings(db,d)[0].state,'queued')
  assert.equal(enqueue(db,b,{delivery}).id,first.id)
  assert.equal(db.prepare('SELECT count(*) n FROM reading_queue').get()?.n,1)
  settle(db,first,composeReading(db,first.id))
  assert.equal(take(db,'A')?.id,ids[2])
  assert.equal(enqueue(db,b,{delivery}).id,first.id)
  assert.equal(readings(db,b)[0].state,'complete')
  assert.equal(readings(db,c)[0].state,'working')
  assert.equal(db.prepare('SELECT count(*) n FROM reading_queue').get()?.n,0)
})

test('072 不接受代交，撤权后查不到阅读版，其他收件人仍有记录',async t=>{
  const {db,delivery,b,c}=await setup(t)
  assert.throws(()=>enqueue(db,b,{delivery,user:'周'}),/仅接收/)
  const {id}=enqueue(db,b,{delivery})
  enqueue(db,c,{delivery})
  const first=take(db,'A')!
  settle(db,first,composeReading(db,id))
  permission(db,{user:'陈',project:'PAY'},'MIN',1,false)
  assert.deepEqual(readings(db,b),[])
  assert.throws(()=>enqueue(db,b,{delivery}),ReportDenied)
  assert.equal(readings(db,c).length,1)
})
