import test from 'node:test'
import assert from 'node:assert/strict'
import { permission } from '../src/snapshot.ts'
import { ReportDenied } from '../src/errors.ts'
import { MissingTask } from '../src/team.ts'
import { submitReading,readReading,claimReading,composeReading,finishReading } from '../src/reading.ts'
import { readingSample } from '../lessons/071/sample.ts'

async function setup(t:{after:(fn:()=>void)=>void}) {
  const r=await readingSample(t)
  return {...r,job:submitReading(r.db,r.b,r.delivery)}
}

test('071 同人同件合并，其他收件人另建，不能替他读',async t=>{
  const {db,delivery,b,c,job}=await setup(t)
  assert.equal(submitReading(db,b,delivery),job)
  assert.notEqual(submitReading(db,c,delivery),job)
  assert.throws(()=>readReading(db,c,job),MissingTask)
  assert.equal(claimReading(db,job,'A'),true)
  assert.equal(claimReading(db,job,'B'),false)
  const original=composeReading(db,job)
  assert.throws(()=>finishReading(db,job,'B',original),/没有执行权/)
  assert.throws(()=>finishReading(db,job,'A',original+'改'),/原周报不符/)
  const receipt=finishReading(db,job,'A',original)
  assert.equal(readReading(db,b,job).receipt,receipt)
  assert.throws(()=>finishReading(db,job,'A',original),/没有执行权/)
  assert.equal(db.prepare('SELECT count(*) n FROM reading_receipts').get()?.n,1)
})

test('071 写入后中断整笔回滚，等待期间撤权阻止重新提交',async t=>{
  const {db,b,job}=await setup(t)
  claimReading(db,job,'A')
  const body=composeReading(db,job)
  assert.throws(()=>finishReading(db,job,'A',body,()=>{throw Error('中断')}),/中断/)
  assert.equal(readReading(db,b,job).state,'working')
  permission(db,{user:'陈',project:'PAY'},'MIN',1,false)
  assert.throws(()=>finishReading(db,job,'A',body),ReportDenied)
  for(const table of ['reading_results','reading_receipts'])
    assert.equal(db.prepare('SELECT count(*) n FROM '+table).get()?.n,0)
})
