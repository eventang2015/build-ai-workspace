import { decide,detail,queue } from '../src/desk-flow.ts'
import { recipients } from '../src/sharing.ts'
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
  return {db,a,b,c,start,id}
}

test('061 退回时能看缺哪份原文，重放旧回执时显示的是当前状态',async t=>{
  const {db,a,b,id,start}=await setup(t)
  const base={version:4,digest:start.digest}
  const opening={...base,id:'submit',action:'submit'}
  assert.equal(detail(db,a,id).stage,'generated')
  assert.throws(()=>detail(db,b,id),ReportDenied)
  assert.deepEqual(queue(db,b),[])
  decide(db,a,id,opening)
  const reason='请补交付承诺'
  decide(db,b,id,{...base,id:'return',action:'return',reason})
  assert.equal(queue(db,a)[0]?.reason,reason)
  assert.match(queue(db,a)[0]?.required??'',/MIN/)
  const updated=decide(db,a,id,{...base,id:'supply',action:'supply',document:'MIN'})
  assert.equal(updated.current.version,5)
  const replay=decide(db,a,id,opening)
  assert.equal(replay.result.stage,'pending')
  assert.equal(replay.current.stage,'resubmitted')
  assert.deepEqual(replay.current,updated.current)
  assert.equal(queue(db,b)[0]?.required,null)
  assert.equal(detail(db,b,id).reason,reason)
})

test('061 禁止伪造决定和借重试读取失权前的批准',async t=>{
  const {db,a,b,id,start}=await setup(t)
  const base={version:4,digest:start.digest}
  for(const input of [null,{},[],{...base,id:'s',action:'submit',actor:'林'},{...base,action:'submit'}])
    assert.throws(()=>decide(db,a,id,input),InvalidRequest)
  assert.deepEqual(queue(db,a),[])
  decide(db,a,id,{...base,id:'s',action:'submit'})
  const input={...base,id:'a',action:'approve',confirm:true,recipients}
  assert.throws(()=>decide(db,b,id,{...input,confirm:false}),InvalidRequest)
  const first=decide(db,b,id,input)
  assert.deepEqual(decide(db,b,id,input),first)
  db.exec("UPDATE reviewers SET active=0,revision=revision+1 WHERE user='陈'")
  assert.deepEqual(queue(db,b),[])
  assert.throws(()=>detail(db,b,id),ReportDenied)
  assert.throws(()=>decide(db,b,id,input),ReportDenied)
  assert.equal(queue(db,a)[0]?.stage,'approved')
  assert.equal(db.prepare('SELECT count(*) n FROM approvals').get()?.n,1)
})
