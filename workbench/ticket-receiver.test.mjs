import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { tickets } from './ticket-receiver.mjs'
import { Uncertain } from '../src/followup.ts'

const payload={target:'PAY',title:'跟进 PAY-103 脱敏回调样本'}

test('080 回环接收端按操作号返回同一回执，不允许重用编号更换目标',async t=>{
  const api=await tickets(':memory:')
  t.after(api.close)
  const op=randomUUID()
  const saved=await api.request(op,payload)
  assert.deepEqual(await api.request(op,payload),saved)
  await assert.rejects(api.request(op,{...payload,target:'PAY-QA'}),/HTTP 409/)
  assert.deepEqual(await api.request(op),saved)
})

test('080 接收端提交后断开，恢复时能直接查到原号',async t=>{
  const api=await tickets(':memory:',{drop:true})
  t.after(api.close)
  const op=randomUUID()
  await assert.rejects(api.request(op,payload),Uncertain)
  const result=await api.request(op)
  assert.equal(result.operation,op)
  assert.equal(result.ticket,'PAY-F1')
  assert.deepEqual(api.calls.map(c=>c.status),['committed-without-response',200])
})
