import test from 'node:test'
import assert from 'node:assert/strict'
import { openTeam,login } from '../src/team.ts'
import { prepareFiles } from '../src/selection.ts'
import { fingerprint,openVectors } from '../src/vector.ts'
import { taskService } from '../src/tasks.ts'
import { permission } from '../src/snapshot.ts'
import { initEditions,freezeReport } from '../src/editions.ts'
import { ReportDenied, InvalidRequest } from '../src/errors.ts'
import { recipients,initSharing,inspect,rebuild,deliver,receive } from '../src/sharing.ts'
import { budget,secret,summary } from '../lessons/051/sample.ts'

import { assign,comment } from '../src/review.ts'
import { approve } from '../src/approval.ts'

function review(db:ReturnType<typeof openTeam>,token:string,task:string,digest:string) {
  const note=comment(db,token,task,4,{block:'risk',body:'核对重建版本'})
  const assignment=assign(db,token,note.id,'陈').id
  const other=login(db,{handle:'member'})
  approve(db,other.token,note.id,{assignment,confirm:true,digest,recipients})
}

const encode=async()=>({model:fingerprint,values:Float32Array.from({length:512},(_,i)=>Number(i===0))})

async function setup(t:{after:(stop:()=>void)=>void},required=false) {
  const db=openTeam(':memory:',openVectors)
  t.after(()=>db.close())
  await prepareFiles(db,encode)
  initEditions(db)
  initSharing(db)
  const {token}=login(db,{handle:'author'})
  const calls:string[]=[]
  const submit=taskService(db,{mode:'fixed',invoke:async(messages,{schema})=>{
    calls.push(JSON.stringify(messages))
    return {content:schema?'{"done":2,"blocked":["PAY-103"]}':'本周首次完成12项。',usage:null,finish:'fixed'}
  }},encode)
  const source=await budget(db,token,encode,required)
  const {id}=await submit(token,'original',{project:'PAY',documents:['KEEP',source]})
  const original=freezeReport(db,token,id,{note:summary})
  return {db,token,id,source,submit,calls,original}
}

test('051 不接受旧确认或被替换的受众，交付重放只有一份，撤权后只挡失权者',async t=>{
  const {db,token,id,submit,calls,original}=await setup(t)
  const confirm={recipients,confirm:true,digest:original.digest}
  assert.equal(inspect(db,token,id).action,'rebuild')
  assert.throws(()=>deliver(db,token,id,confirm),ReportDenied)
  const result=await rebuild(db,token,id,submit)
  assert.ok(calls[1].includes(secret))
  assert.doesNotMatch(JSON.stringify([calls.slice(2),result]),/BP730|金色方案/)
  const child=result.item.task
  assert.throws(()=>deliver(db,token,child,confirm),InvalidRequest)
  const approved={...confirm,digest:result.digest}
  assert.throws(()=>deliver(db,token,child,{...approved,recipients:recipients.slice(1)}),InvalidRequest)
  assert.throws(()=>deliver(db,token,child,approved),ReportDenied)
  review(db,token,child,result.digest)
  const receipt=deliver(db,token,child,approved)
  assert.deepEqual(deliver(db,token,child,approved),receipt)
  assert.equal(db.prepare('SELECT count(*) n FROM inbox').get()?.n,6)
  const link=String(receipt.id)
  const a=login(db,{handle:'member'}).token,b=login(db,{handle:'reader1'}).token
  permission(db,{project:'PAY',user:'陈'},'KEEP',1,false)
  initSharing(db)
  assert.throws(()=>receive(db,a,link),ReportDenied)
  assert.deepEqual(receive(db,b,link).view,result.view)
  assert.throws(()=>deliver(db,token,child,approved),ReportDenied)
})

test('051 必需预算不能替换，迁移到缺少工单权限也不能重建',async t=>{
  const {db,token,id,source,submit,calls}=await setup(t,true)
  assert.equal(inspect(db,token,id).action,'stop')
  await assert.rejects(rebuild(db,token,id,submit),ReportDenied)
  for(const user of recipients) permission(db,{user,project:'PAY'},source,1,true)
  assert.equal(inspect(db,token,id).action,'confirm')
  permission(db,{project:'PAY',user:'吴'},'D',1,false)
  assert.equal(inspect(db,token,id).action,'stop')
  await assert.rejects(rebuild(db,token,id,submit),ReportDenied)
  assert.equal(calls.length,2)
  assert.equal(db.prepare('SELECT count(*) n FROM deliveries').get()?.n,0)
})
test('051 重建过程中撤销共同资料，第二次模型请求和派生私稿都停止',async t=>{
  const {db,token,id}=await setup(t)
  let calls=0
  const submit=taskService(db,{mode:'fixed',invoke:async()=>{
    calls++
    permission(db,{project:'PAY',user:recipients[3]},'KEEP',1,false)
    return {content:'{"done":2,"blocked":["PAY-103"]}',usage:null,finish:'fixed'}
  }},encode)
  await assert.rejects(rebuild(db,token,id,submit),ReportDenied)
  assert.equal(calls,1)
  assert.equal(db.prepare('SELECT count(*) n FROM drafts').get()?.n,1)
  assert.equal(db.prepare('SELECT count(*) n FROM deliveries').get()?.n,0)
})

test('051 第四人登记出错，回执和前三条收件记录一起回滚',async t=>{
  const {db,token,id,submit}=await setup(t)
  const {item,digest}=await rebuild(db,token,id,submit)
  review(db,token,item.task,digest)
  db.exec(`CREATE TRIGGER break_inbox BEFORE INSERT ON inbox WHEN new.user='许'
    BEGIN SELECT RAISE(ABORT,'收件测试中断'); END;`)
  assert.throws(()=>deliver(db,token,item.task,{digest,recipients,confirm:true}),/收件测试中断/)
  for(const table of ['inbox','deliveries'])
    assert.equal(db.prepare('SELECT count(*) n FROM '+table).get()?.n,0)
})
