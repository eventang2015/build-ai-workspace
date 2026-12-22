import test from 'node:test'
import observed from '../lessons/056/observed.json' with {type:'json'}
import assert from 'node:assert/strict'
import { openTeam,login } from '../src/team.ts'
import { initEditions,freezeReport } from '../src/editions.ts'
import { initChanges,latest } from '../src/wording.ts'
import { inspect,initSharing,deliver,recipients } from '../src/sharing.ts'
import { approve } from '../src/approval.ts'
import { comment,assign,edit } from '../src/review.ts'
import { taskService } from '../src/tasks.ts'
import { ReportDenied,InvalidRequest } from '../src/errors.ts'
import { permission } from '../src/snapshot.ts'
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
  const mark=comment(db,a,id,4,{block:'risk',body:'检查风险表述'}).id
  return {db,a,b,c,start,mark,id}
}
test('056 仅接受当前转交的原版原名单，审批重试复用记录，发送前重新查资料',async t=>{
  const {db,a,b,c,start,mark,id}=await setup(t)
  const body={digest:start.digest,recipients,confirm:true}
  assert.throws(()=>approve(db,b,mark,body),ReportDenied)
  const decision={...body,assignment:assign(db,a,mark,'陈').id}
  for(const token of [a,c]) assert.throws(()=>approve(db,token,mark,decision),ReportDenied)
  for(const changed of [{digest:'other'},{confirm:false},{recipients:recipients.slice(1)},{actor:'陈'}])
    assert.throws(()=>approve(db,b,mark,{...decision,...changed}),InvalidRequest)
  assert.equal(inspect(db,a,id).approval,null)
  assert.throws(()=>deliver(db,a,id,body),ReportDenied)
  const approval=approve(db,b,mark,decision)
  assert.deepEqual(approve(db,b,mark,decision),approval)
  assert.equal(inspect(db,a,id).approval,approval.id)
  permission(db,{project:'PAY',user:'吴'},'KEEP',1,false)
  assert.throws(()=>deliver(db,a,id,body),ReportDenied)
  assert.equal(db.prepare('SELECT count(*) n FROM deliveries').get()?.n,0)
})
test('056 当前版的修改人不能复核自己的内容，旧批准不能交付新版',async t=>{
  const {db,a,b,start,mark,id}=await setup(t)
  const body={digest:start.digest,recipients,confirm:true}
  const decision={...body,assignment:assign(db,a,mark,'陈').id}
  approve(db,b,mark,decision)
  edit(db,b,id,4,{base:start.digest,note:'本次采用事件、工单以及所选资料。'})
  assert.throws(()=>deliver(db,a,id,body),ReportDenied)
  const digest=latest(db,a,id).digest
  const next=comment(db,a,id,5,{block:'sources',body:'请复核说明'})
  const assignment=assign(db,a,next.id,'陈').id
  assert.throws(()=>approve(db,b,next.id,{...body,digest,assignment}),ReportDenied)
  assert.throws(()=>deliver(db,a,id,{...body,digest},5),ReportDenied)
  assert.equal(db.prepare('SELECT count(*) n FROM deliveries').get()?.n,0)
})
test('056 撤销再恢复后需要新转交与复核，不能让旧确认复活',async t=>{
  const {db,a,b,start,mark,id}=await setup(t)
  const body={digest:start.digest,recipients,confirm:true}
  const decision={...body,assignment:assign(db,a,mark,'陈').id}
  const first=approve(db,b,mark,decision)
  assert.throws(()=>db.exec('UPDATE reviewers SET active=0'),/修订号/)
  db.exec('UPDATE reviewers SET active=0,revision=revision+1')
  assert.throws(()=>deliver(db,a,id,body),ReportDenied)
  db.exec('UPDATE reviewers SET active=1,revision=revision+1')
  assert.throws(()=>approve(db,b,mark,decision),ReportDenied)
  const assignment=assign(db,a,mark,'陈').id
  assert.throws(()=>deliver(db,a,id,body),ReportDenied)
  assert.throws(()=>approve(db,b,mark,decision),InvalidRequest)
  const second=approve(db,b,mark,{...body,assignment})
  assert.notEqual(second.id,first.id)
  const receipt=deliver(db,a,id,body)
  assert.equal(db.prepare('SELECT approval FROM delivery_approval WHERE delivery=?').get(String(receipt.id))?.approval,second.id)
})

test('056 复算十份演练记录，回执与确认对应，五个撤权时点均拒绝交付',()=>{
  const {measurements,normal,revoked}=observed
  assert.equal(normal.length,5)
  assert.equal(new Set(normal.map(r=>r.receipt.id)).size,5)
  assert.equal(new Set([...normal,...revoked].map(r=>r.task)).size,10)
  assert.equal(measurements.length,20)
  for(const [i,row] of measurements.entries()) {
    assert.equal(row.task,Math.floor(i/2)+1)
    if(i%2) assert.equal(row.content,'本周首次完成12项。')
    else assert.deepEqual(JSON.parse(row.content),{done:2,blocked:['PAY-103']})
  }
  for(const {task,receipt,approval,denials} of normal) {
    assert.equal(receipt.task,task)
    assert.equal(receipt.version,5)
    assert.equal(approval.version,receipt.version)
    assert.equal(approval.digest,receipt.digest)
    assert.equal(approval.actor,'陈')
    assert.deepEqual(JSON.parse(approval.audience),recipients)
    assert.deepEqual(denials.map(row=>row.status),[403,403,409,403,403,400])
  }
  assert.deepEqual(revoked.map(r=>r.stage),['转交前','待办后','打开评论后','复核后','发送前'])
  for(const row of revoked) {
    assert.equal(row.deliveries,0)
    assert.equal(row.denials.filter(d=>d.path.endsWith('/deliver')&&d.status===403).length,2)
  }
})
