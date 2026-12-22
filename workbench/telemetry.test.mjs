import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { traceBook } from './telemetry.mjs'
import { step } from '../src/steps.ts'

test('083 顺序执行，异常仍向上传递，排队与模型计时分开',async t=>{
  const book=traceBook('fixed')
  t.after(()=>book.close())
  const a=randomUUID(),b=randomUUID()
  const order=[]
  let release
  const gate=new Promise(resolve=>{release=resolve})
  const first=book.dispatch(a,async()=>step('model',async()=>{
    order.push('first')
    await gate
    throw Error('不要收集原文 ZX29')
  }))
  const second=book.dispatch(b,async()=>step('model',async()=>{
    order.push('next')
    return '机密 QZ491'
  }))
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(order,['first'])
  release()
  await assert.rejects(first,/ZX29/)
  assert.equal(await second,'机密 QZ491')
  const prior=await book.read(a),later=await book.read(b)
  assert.ok(prior.rows.find(r=>r.name==='model').failed)
  assert.ok(later.rows.every(r=>!r.failed))
  assert.ok(later.rows.find(r=>r.name==='waiting').ms>0)
  assert.notEqual(prior.rows[0].traceId,later.rows[0].traceId)
  assert.ok(!/ZX29|QZ491/.test(JSON.stringify([prior,later])))
})

test('083 限制任务与片段数量，丢失追踪不阻止后续动作',async t=>{
  const book=traceBook('fixed')
  t.after(()=>book.close())
  const first=randomUUID()
  await book.dispatch(first,async()=>{})
  for(let i=0;i<50;i++) await book.related(first,'approve',()=>i)
  const {rows,partial}=await book.read(first)
  assert.equal(rows.length,48)
  assert.ok(partial)
  for(let i=0;i<32;i++) await book.dispatch(randomUUID(),async()=>{})
  assert.deepEqual((await book.read(first)).rows,[])
  assert.equal(await book.related(first,'approve',()=>true),true)
})
