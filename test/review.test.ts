import test from 'node:test'
import assert from 'node:assert/strict'
import { openTeam,login } from '../src/team.ts'
import { initEditions,freezeReport } from '../src/editions.ts'
import { initChanges,latest } from '../src/wording.ts'
import { initReviews,comment,assign,thread,anchor,todos,edit,EditConflict } from '../src/review.ts'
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
  initReviews(db)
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
test('055 第二人先提交，作者冲突，旧评论不自动获得新版访问权',async t=>{
  const {db,a,b,c,id,mark,start}=await setup(t)
  assert.throws(()=>anchor(db,c,mark),ReportDenied)
  assert.throws(()=>anchor(db,b,mark),ReportDenied)
  assert.throws(()=>assign(db,a,mark,'访客'),ReportDenied)
  assert.throws(()=>assign(db,a,mark,'林'),ReportDenied)
  const first=assign(db,a,mark,'陈')
  assert.deepEqual(first,assign(db,a,mark,'陈'))
  assert.equal(todos(db,b).length,1)
  assert.deepEqual(thread(db,b,id,4).view,start.view)
  const input={base:start.digest,note:'本次参考资料、工单和本期事件。'}
  assert.equal(edit(db,b,id,4,input).version,5)
  assert.throws(()=>edit(db,a,id,4,{...input,note:'依据资料、事件、工单。'}),EditConflict)
  assert.equal(latest(db,a,id).item.note,input.note)
  assert.throws(()=>thread(db,b,id,5),ReportDenied)
  assert.deepEqual(anchor(db,b,mark).view,start.view)
  assert.equal(db.prepare('SELECT actor FROM manual_edits').get()?.actor,'陈')
})

test('055 项目成员不自动具备复核权，撤销来源后停止展示待办和原文',async t=>{
  const {db,a,b,id,mark}=await setup(t)
  assert.throws(()=>comment(db,a,id,4,{block:'other',body:'内容'}),InvalidRequest)
  assign(db,a,mark,'陈')
  permission(db,{project:'PAY',user:'陈'},'KEEP',1,false)
  assert.deepEqual(todos(db,b),[])
  assert.throws(()=>anchor(db,b,mark),ReportDenied)
  assert.throws(()=>assign(db,a,mark,'陈'),ReportDenied)
  permission(db,{project:'PAY',user:'陈'},'KEEP',1,true)
  db.exec("UPDATE reviewers SET active=0,revision=revision+1")
  assert.throws(()=>anchor(db,b,mark),ReportDenied)
  assert.throws(()=>assign(db,a,mark,'陈'),ReportDenied)
  db.exec("UPDATE reviewers SET active=1,revision=revision+1")
  assert.deepEqual(todos(db,b),[])
  assert.throws(()=>anchor(db,b,mark),ReportDenied)
})
