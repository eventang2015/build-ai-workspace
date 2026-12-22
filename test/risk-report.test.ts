import { initRiskReports,report,reportView } from '../src/risk-report.ts'
import { initStudies,plan,execute } from '../src/investigation.ts'
import { ceiling,type Tool } from '../src/investigation-plan.ts'
import { permission } from '../src/snapshot.ts'
import type { Engine } from '../src/application.ts'
import { decide } from '../src/desk-flow.ts'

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
  initRiskReports(db)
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


async function pending(t:Parameters<typeof setup>[0]) {
  const {db,a,b,id,input,send}=await setup(t)
  const initial=await plan(db,a,id,input,response('ticket'),measure)
  send({id:initial.steps[0].id,confirm:true})
  const next=await plan(db,a,id,input,response('minutes'),measure)
  return {db,a,b,id,approve:{id:next.steps[1].id,confirm:true,report:true}}
}
function model(count:number,during=()=>{}) : Engine {
  let index=0
  const answers=[{tool:'risk'},{tool:'numbers'},{count,owner:'测试组',reason:'未核实'}]
  return {mode:'fixed',invoke:async()=>{
    during()
    return {content:JSON.stringify(answers[index++]),
      usage:{prompt_tokens:100,completion_tokens:15},finish:'stop'}
  }}
}
test('064 复审人能追溯同一版的核对回执，两个窗口不能重复请求',async t=>{
  const {db,a,b,id,approve}=await pending(t)
  let requests=0
  const engine=model(12,()=>{requests++})
  await assert.rejects(report(db,a,id,{...approve,confirm:false},engine,measure),InvalidRequest)
  await assert.rejects(report(db,a,id,{...approve,id:'bad'},engine,measure),InvalidRequest)
  assert.equal(requests,0)
  const first=report(db,a,id,approve,engine,measure)
  await assert.rejects(report(db,a,id,approve,engine,measure),InvalidRequest)
  const saved=await first
  assert.equal(requests,3)
  assert.equal(saved.receipt.route,'single')
  assert.equal(saved.receipt.requests,3)
  const view=reportView(db,b,id)
  assert.equal(view.stage,'resubmitted')
  assert.ok('receipt' in view)
  assert.deepEqual(view.receipt,saved.receipt)
  assert.equal(db.prepare('SELECT count(*) n FROM approvals').get()?.n,0)
})
test('064 错数或生成中失权都不能写入复审稿',async t=>{
  for(const failure of ['wrong','lost']) {
    const {db,a,id,approve}=await pending(t)
    let requests=0
    const engine=failure==='wrong'?model(11):model(12,()=>{
      requests++
      permission(db,{user:'林',project:'PAY'},'MIN',1,false)
    })
    await assert.rejects(report(db,a,id,approve,engine,measure),failure==='wrong'?InvalidRequest:ReportDenied)
    if(failure==='lost') assert.equal(requests,1)
    assert.equal(db.prepare('SELECT count(*) n FROM editions').get()?.n,1)
    assert.equal(db.prepare('SELECT state FROM risk_reports').get()?.state,'blocked')
    assert.equal(db.prepare('SELECT stage FROM review_flow').get()?.stage,'returned')
  }
})
