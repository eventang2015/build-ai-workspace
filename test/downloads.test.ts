import { initDownloads,policyVersion,downloads } from '../src/downloads.ts'
import { initAccess } from '../src/access.ts'
import { permission,transaction } from '../src/snapshot.ts'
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
  const [a,b]=['author','member'].map(handle=>login(db,{handle}).token)
  const submit=taskService(db,{mode:'fixed',invoke:async(_,{schema})=>({
    content:schema?'{"done":2,"blocked":["PAY-103"]}':'本周首次完成12项。',usage:null,finish:'fixed'
  })},encode)
  const {id}=await submit(a,'review',{project:'PAY',documents:['KEEP']})
  freezeReport(db,a,id,{note:'据本期事件、工单和资料编写。'})
  initAccess(db)
  db.exec('CREATE TABLE tenant_identity(id INTEGER PRIMARY KEY)')
  initDownloads(db)
  return {db,a,b,id,policy:downloads(db)}
}

test('068 权限变更和版本一起提交或回滚，缓存仍命中时也必须检查当前版本',async t=>{
  const {db,a,id,policy}=await setup(t)
  const ticket=policy.begin(a,id,'first')
  const deny="INSERT INTO document_rules VALUES(?,4,'user','林','export','deny')"
  assert.throws(()=>transaction(db,()=>{
    db.prepare(deny).run(id)
    assert.ok(policyVersion(db)>ticket.revision)
    throw Error('撤销本次实验变更')
  }),/撤销本次/)
  assert.equal(policyVersion(db),ticket.revision)
  assert.deepEqual(policy.begin(a,id,'first'),ticket)
  db.prepare(deny).run(id)
  assert.throws(()=>policy.begin(a,id,'new'),ReportDenied)
  assert.deepEqual(policy.stats(),{size:1,hits:2,stale:1})
  let sends=0
  const send=()=>{sends++}
  assert.throws(()=>policy.send(a,ticket,send),ReportDenied)
  db.exec('DELETE FROM document_rules')
  assert.throws(()=>policy.send(a,ticket,send),ReportDenied)
  assert.throws(()=>downloads(db).begin(a,id,'first'),ReportDenied)
  assert.equal(sends,0)
  policy.send(a,policy.begin(a,id,'new'),send)
  assert.equal(sends,1)
})

test('068 换会话、资料撤回再恢复或权限版本缺失时都不能交付旧任务',async t=>{
  const {db,a,b,id,policy}=await setup(t)
  const ticket=policy.begin(a,id,'req')
  const fail=()=>assert.fail('不应交付')
  assert.throws(()=>policy.send(b,ticket,fail),ReportDenied)
  assert.throws(()=>policy.begin(a,id,'不规范的编号'),InvalidRequest)
  for(const ok of [false,true]) permission(db,{project:'PAY',user:'林'},'D',1,ok)
  assert.throws(()=>policy.send(a,ticket,fail),ReportDenied)
  assert.throws(()=>policy.begin(a,id,'req'),ReportDenied)
  db.exec('DELETE FROM permission_clock')
  assert.throws(()=>initDownloads(db),ReportDenied)
  assert.throws(()=>policy.begin(a,id,'again'),ReportDenied)
})
