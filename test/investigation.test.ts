import { initStudies,plan,execute,inquiry } from '../src/investigation.ts'
import { route,ceiling,type Tool } from '../src/investigation-plan.ts'
import { permission } from '../src/snapshot.ts'
import type { Engine } from '../src/application.ts'
import { decide,detail } from '../src/desk-flow.ts'

import test from 'node:test'
import assert from 'node:assert/strict'
import { openTeam,login } from '../src/team.ts'
import { initEditions,freezeReport } from '../src/editions.ts'
import { initChanges } from '../src/wording.ts'
import { initSharing } from '../src/sharing.ts'
import { taskService } from '../src/tasks.ts'
import { ReportDenied,InvalidRequest } from '../src/errors.ts'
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
  const [a,b,c]=['author','member','guest'].map(handle=>login(db,{handle}).token)
  const submit=taskService(db,{mode:'fixed',invoke:async(_,{schema})=>({
    content:schema?'{"done":2,"blocked":["PAY-103"]}':'本周首次完成12项。',usage:null,finish:'fixed'
  })},encode)
  const {id}=await submit(a,'review',{project:'PAY',documents:['KEEP']})
  const start=freezeReport(db,a,id,{note:'据本期事件、工单和资料编写。'})
  initStudies(db)
  const base={version:4,digest:start.digest}
  decide(db,a,id,{...base,id:'submit',action:'submit'})
  decide(db,b,id,{...base,id:'reject',action:'return',reason:'补交样约定'})
  const calls:Tool[]=[]
  const input={...base,...ceiling}
  const send=(body:unknown)=>execute(db,a,id,body,tool=>calls.push(tool))
  return {db,a,b,input,id,send,calls}
}

const measure=async()=>100
const response=(tool:string,actual=100):Engine=>({mode:'fixed',invoke:async()=>({
  content:JSON.stringify({tool}),usage:{prompt_tokens:actual,completion_tokens:9},finish:'stop'
})})

test('062 提议与扩大来源都要单独授权，核对两个工具与复审结果',async t=>{
  const {db,a,b,input,id,send,calls}=await setup(t)
  const one=await plan(db,a,id,input,response('ticket'),measure)
  assert.equal(one.spent,109)
  assert.equal(one.queries,0)
  const first={id:one.steps[0].id,confirm:true}
  for(const altered of [{...first,confirm:false},{...first,id:'unknown'},{...first,tool:'minutes'}])
    assert.throws(()=>send(altered),InvalidRequest)
  assert.deepEqual(calls,[])
  const partial=send(first)
  assert.match(partial.steps[0].read?.text??'',/阻塞/)
  assert.throws(()=>send(first),InvalidRequest)
  await assert.rejects(plan(db,a,id,{...input,tokens:767},response('minutes'),measure),InvalidRequest)
  const two=await plan(db,a,id,input,response('minutes'),measure)
  assert.equal(two.spent,218)
  assert.throws(()=>send(first),InvalidRequest)
  assert.deepEqual(calls,['ticket'])
  const complete=send({id:two.steps[1].id,confirm:true})
  assert.deepEqual(calls,['ticket','minutes'])
  assert.equal(complete.phase,'submitted')
  assert.match(complete.steps[1].read?.ref.locator??'',/第 2 页/)
  const current=detail(db,b,id)
  assert.equal(current.version,5)
  assert.equal(current.stage,'resubmitted')
  assert.match(JSON.stringify(current.view),/延期原因未核实/)
  assert.equal(db.prepare('SELECT count(*) n FROM approvals').get()?.n,0)
})

test('062 超限、未知工具、过早补查或模型用量对不上时零查询',async t=>{
  const {db,a,input,id,send,calls}=await setup(t)
  assert.throws(()=>route('{"tool":"minutes"}',false),InvalidRequest)
  assert.throws(()=>route('{"tool":"ticket"}',true),InvalidRequest)
  assert.throws(()=>route('{"tool":"admin"}',false),InvalidRequest)
  assert.throws(()=>route('{"tool":"ticket","extra":true}',false),InvalidRequest)
  for(const change of [{tokens:769},{queries:3},{queries:-1}])
    await assert.rejects(plan(db,a,id,{...input,...change},response('ticket'),measure),InvalidRequest)
  let requests=0
  const blocked:Engine={mode:'fixed',invoke:async()=>{requests++;throw Error('不应发送')}}
  await assert.rejects(plan(db,a,id,{...input,tokens:147},blocked,measure),/剩余令牌不足/)
  assert.equal(requests,0)
  assert.equal(inquiry(db,a,id)?.phase,'stopped')
  assert.throws(()=>send({id:'none',confirm:true}),InvalidRequest)
  const other=await setup(t)
  await assert.rejects(plan(other.db,other.a,other.id,other.input,response('ticket',101),measure),/用量无法核对/)
  assert.deepEqual(calls,[])
  assert.deepEqual(other.calls,[])
})

test('062 重复提交计划、补查超出次数、撤权再授权都不放行',async t=>{
  const {db,a,input,id,send,calls}=await setup(t)
  input.queries=1
  const first=plan(db,a,id,input,response('ticket'),measure)
  await assert.rejects(plan(db,a,id,input,response('ticket'),measure),InvalidRequest)
  const step=(await first).steps[0]
  send({id:step.id,confirm:true})
  await assert.rejects(plan(db,a,id,input,response('minutes'),measure),/查询次数已用尽/)
  assert.deepEqual(calls,['ticket'])
  const other=await setup(t)
  const pending=await plan(other.db,other.a,other.id,other.input,response('ticket'),measure)
  for(const ok of [false,true]) permission(other.db,{project:'PAY',user:'林'},'D',1,ok)
  assert.throws(()=>other.send({id:pending.steps[0].id,confirm:true}),ReportDenied)
  assert.deepEqual(other.calls,[])
})
