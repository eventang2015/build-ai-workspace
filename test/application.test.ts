import { strict as assert } from 'node:assert'
import test from 'node:test'
import { createReports, type Engine, InvalidRequest, parseReport } from '../src/application.ts'
import { initPreferences, saveOrder } from '../src/preferences.ts'
import { permission } from '../src/snapshot.ts'
import { scene } from '../lessons/045/sample.ts'
import { author } from '../lessons/044/sample.ts'

const fixed:Engine={mode:'fixed',invoke:async(_messages,{schema})=>{
  const content=!schema?'本周首次完成13项。':Object.hasOwn((schema as {properties:object}).properties,'done')?
    '{"done":2,"blocked":["PAY-103"]}':'{"blocked":"PAY-103","owner":"测试组","due":"12月22日前","source":"M1"}'
  return {content,usage:null,finish:'fixed'}
}}

test('046 非法请求和另一成员在生成前停止，模型调用为零',async t=>{
  const db=initPreferences(scene())
  t.after(()=>db.close())
  let calls=0
  const run=createReports(db,{mode:'fixed',invoke:async()=>{calls++;throw Error('不应调用')}})
  for(const bad of [null,[],{},'PAY',{project:'OPS'},{project:'PAY',first:'other'},
    {project:'PAY',user:'林'},{project:'PAY',sources:['D']}]) {
    assert.throws(()=>parseReport(bad),InvalidRequest)
    await assert.rejects(run(author,bad),InvalidRequest)
  }
  await assert.rejects(run({...author,user:'陈'},{project:'PAY'}),/无可用/)
  permission(db,author,'D',1,false)
  await assert.rejects(run(author,{project:'PAY'}),/未获准/)
  assert.equal(calls,0)
})

test('046 已存顺序和本次覆盖影响排版，错误统计未进入交付',async t=>{
  const db=initPreferences(scene())
  t.after(()=>db.close())
  saveOrder(db,author,'risk','确认')
  const run=createReports(db,fixed)
  const a=await run(author,{project:'PAY',first:'total'})
  const b=await run(author,{project:'PAY'})
  assert.notEqual(a.taskId,b.taskId)
  assert.notEqual(a.draftId,b.draftId)
  assert.equal(a.checks.weekly,false)
  assert.match(a.markdown,/首次完成12项[\s\S]*阻塞/)
  assert.match(b.markdown,/阻塞[\s\S]*首次完成12项/)
  assert.doesNotMatch(a.markdown,/13项|完成数：2/)
  assert.deepEqual(a.sources,b.sources)
  assert.deepEqual(a.missing,b.missing)
})

test('046 MCP 周报返回期间失权，拒绝后续生成',async t=>{
  const db=initPreferences(scene())
  t.after(()=>db.close())
  let calls=0
  const run=createReports(db,{mode:'fixed',invoke:async(messages,options)=>{
    calls++
    permission(db,author,'MIN',1,false)
    return fixed.invoke(messages,options)
  }})
  await assert.rejects(run(author,{project:'PAY'}),/未获准/)
  assert.equal(calls,1)
})
