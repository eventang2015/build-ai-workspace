import test from 'node:test'
import assert from 'node:assert/strict'
import { openTeam, login, MissingTask } from '../src/team.ts'
import { openVectors, fingerprint } from '../src/vector.ts'
import { prepareFiles } from '../src/selection.ts'
import { taskService } from '../src/tasks.ts'
import { initEditions, freezeReport,openEdition } from '../src/editions.ts'
import { initChanges,accept,latest,propose,VersionConflict,blocks,differences } from '../src/wording.ts'
import { permission } from '../src/snapshot.ts'
import { author } from '../lessons/044/sample.ts'
import { ReportDenied,InvalidRequest } from '../src/errors.ts'
import type { Engine } from '../src/application.ts'

const note='依据本期事件、工单及所选资料整理。'
const alternative='以所选资料、本期事件和工单为依据。'
const engine=(text:string):Engine=>({mode:'fixed',invoke:async()=>({content:text,usage:null,finish:'fixed'})})
const encode=async()=>({model:fingerprint,values:Float32Array.from({length:512},(_,i)=>Number(!i))})

async function setup(t:{after:(done:()=>void)=>void}) {
  const db=openTeam(':memory:',openVectors)
  t.after(()=>db.close())
  initEditions(db)
  initChanges(db)
  await prepareFiles(db,encode)
  const {token}=login(db,{handle:'author'})
  const run=taskService(db,{mode:'fixed',invoke:async(_,{schema})=>({
    content:schema?'{"done":2,"blocked":["PAY-103"]}':'本周首次完成12项。',usage:null,finish:'fixed'
  })},encode)
  const {id}=await run(token,'manual',{project:'PAY',documents:['KEEP']})
  const before=freezeReport(db,token,id,{note,risk:'复核排班。',plan:'保留讨论时间。'})
  const request={block:'sources',digest:before.digest}
  return {db,token,id,before,request}
}

test('053 确认只追加新稿，旧稿、引文和两处手工文字保持原样，旧建议不得覆盖',async t=>{
  const {db,token,id,before,request}=await setup(t)
  const a=await propose(db,token,id,request,engine(alternative))
  const b=await propose(db,token,id,request,engine('工单、事件与所选资料是本次依据。'))
  assert.throws(()=>accept(db,token,id,{id:a.id,confirm:false}),InvalidRequest)
  assert.deepEqual(latest(db,token,id),before)
  const after=accept(db,token,id,{id:a.id,confirm:true})
  assert.deepEqual(after.item,{...before.item,version:5,note:alternative})
  assert.deepEqual(before.view.references,after.view.references)
  assert.deepEqual(differences(before.item,after.item),['sources'])
  assert.deepEqual(openEdition(db,token,id,4),before)
  assert.throws(()=>accept(db,token,id,{id:b.id,confirm:true}),VersionConflict)
  const legacy=structuredClone(before.item)
  legacy.sections.forEach(s=>delete s.key)
  assert.deepEqual([...blocks(legacy).keys()],['summary','risk','completed','plan','sources'])
  legacy.sections.pop()
  assert.throws(()=>blocks(legacy),/缺少/)
})

test('053 越界区块、原样输出、丢类别、增数字、换身份和撤权均不保存',async t=>{
  const {db,token,id,request}=await setup(t)
  await assert.rejects(propose(db,token,id,{...request,block:'risk'},engine(alternative)),InvalidRequest)
  for(const text of [note,'依据工单。',alternative+' 7','x\ny'])
    await assert.rejects(propose(db,token,id,request,engine(text)),InvalidRequest)
  const next=await propose(db,token,id,request,engine(alternative))
  const approve={id:next.id,confirm:true}
  assert.throws(()=>accept(db,login(db,{handle:'member'}).token,id,approve),MissingTask)
  permission(db,author,'D',1,false)
  assert.throws(()=>accept(db,token,id,approve),ReportDenied)
  assert.equal(db.prepare('SELECT count(*) n FROM editions').get()?.n,1)
})
