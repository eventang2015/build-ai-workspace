import { initComparison,comparison,retract } from '../src/comparison.ts'
import { consistent } from '../src/correction.ts'
import { receive } from '../src/sharing.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { openTeam,login } from '../src/team.ts'
import { initEditions,freezeReport } from '../src/editions.ts'
import { VersionConflict,initChanges,latest } from '../src/wording.ts'
import { inspect,initSharing,deliver,recipients } from '../src/sharing.ts'
import { approve } from '../src/approval.ts'
import { comment,assign } from '../src/review.ts'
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
  initComparison(db)
  await prepareFiles(db,encode)
  const [a,b,c]=['author','member','guest'].map(handle=>login(db,{handle}).token)
  const submit=taskService(db,{mode:'fixed',invoke:async(_,{schema})=>({
    content:schema?'{"done":2,"blocked":["PAY-103"]}':'本周首次完成12项。',usage:null,finish:'fixed'
  })},encode)
  const {id}=await submit(a,'review',{project:'PAY',documents:['MIN']})
  const start=freezeReport(db,a,id,{note:'据本期事件、工单和资料编写。'})
  const mark=comment(db,a,id,4,{block:'risk',body:'检查风险表述'}).id
  const op=(action:string)=>comparison(db,a,id,{action,base:start.digest})
  const allow=(ok:boolean)=>permission(db,{user:'林',project:'PAY'},'PREV',1,ok)
  const pass=()=>approve(db,b,mark,{assignment:assign(db,a,mark,'陈').id,digest:start.digest,recipients,confirm:true})
  return {db,a,b,c,start,mark,id,op,allow,pass}
}

test('099 未复核或缺上期时不可另存，补入后失权不能读对比或提交',async t=>{
  const {db,a,id,op,allow,pass}=await setup(t)
  assert.throws(()=>op('request'),ReportDenied)
  pass()
  allow(false)
  initComparison(db)
  assert.deepEqual(op('request'),{stage:'requested',comparison:null})
  assert.throws(()=>op('save'),InvalidRequest)
  assert.throws(()=>op('load'),ReportDenied)
  allow(true)
  assert.equal(op('load').comparison,'本期 12 项，上期 9 项，增加 3 项。')
  allow(false)
  for(const action of ['inspect','save']) assert.throws(()=>op(action),ReportDenied)
  assert.equal(latest(db,a,id).item.version,4)
})

test('099 另存仅一次，提交中断完整回滚，篡改数字或引文均不能通过检查',async t=>{
  const {db,a,start,id,op,pass}=await setup(t)
  pass()
  assert.throws(()=>comparison(db,a,id,{action:'request',base:start.digest,count:15}),InvalidRequest)
  op('request')
  assert.throws(()=>op('request'),VersionConflict)
  op('load')
  db.exec("CREATE TRIGGER interruption BEFORE UPDATE ON comparison_requests WHEN NEW.stage='saved' BEGIN SELECT RAISE(ABORT,'停止'); END")
  assert.throws(()=>op('save'),/停止/)
  assert.equal(latest(db,a,id).item.version,4)
  db.exec('DROP TRIGGER interruption')
  op('save')
  assert.throws(()=>op('save'),VersionConflict)
  const {item}=latest(db,a,id)
  assert.equal(consistent(db,item),true)
  const f=item.sections[2].facts[1],before=f.text
  f.text=before.replace('12','15')
  assert.equal(consistent(db,item),false)
  f.text=before
  f.ref.locator='C51'
  assert.equal(consistent(db,item),false)
})

test('099 v4 复核不随稿复制，撤回只能由作者确认，重复交付不能恢复已撤回链接',async t=>{
  const {db,a,b,id,op,pass}=await setup(t)
  pass()
  for(const action of ['request','load','save']) op(action)
  assert.equal(inspect(db,a,id,5).approval,null)
  const body={confirm:true,recipients,digest:latest(db,a,id).digest}
  assert.throws(()=>deliver(db,a,id,body,5),ReportDenied)
  const next=comment(db,a,id,5,{block:'completed',body:'请核对上期'})
  approve(db,b,next.id,{...body,assignment:assign(db,a,next.id,'陈').id})
  const receipt=String(deliver(db,a,id,body,5).id)
  const undo={confirm:true,digest:body.digest}
  assert.throws(()=>retract(db,b,receipt,undo),ReportDenied)
  assert.throws(()=>retract(db,a,receipt,{...undo,confirm:false}),ReportDenied)
  assert.equal(receive(db,b,receipt).digest,body.digest)
  const event=retract(db,a,receipt,undo)
  assert.deepEqual(retract(db,a,receipt,undo),event)
  assert.equal(deliver(db,a,id,body,5).id,receipt)
  assert.equal(inspect(db,a,id,5).withdrawn,true)
  assert.throws(()=>receive(db,b,receipt),ReportDenied)
})
