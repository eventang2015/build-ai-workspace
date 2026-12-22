import { advance,status } from '../src/workflow.ts'
import { KeyConflict } from '../src/team.ts'
import { move } from '../src/workflow-state.ts'
import { VersionConflict } from '../src/wording.ts'
import test from 'node:test'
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
  return {db,a,b,c,start,id}
}

test('058 退回补证后只追加一次，重复事件不能换参数，原确认不能批准新版本',async t=>{
  const {db,a,b,c,id,start}=await setup(t)
  const old={version:4,digest:start.digest}
  const submit={...old,id:'open',action:'submit'} as const
  assert.throws(()=>advance(db,c,id,submit),ReportDenied)
  const first=advance(db,a,id,submit)
  assert.equal(first.stage,'pending')
  assert.throws(()=>advance(db,a,id,{...submit,action:'cancel'}),KeyConflict)
  const refuse={...old,action:'return',reason:'缺少项目纪要',id:'back'} as const
  assert.equal(advance(db,b,id,refuse).stage,'returned')
  const supply={...old,action:'supply',document:'MIN',id:'evidence'} as const
  const next=advance(db,a,id,supply)
  assert.deepEqual(advance(db,a,id,supply),next)
  assert.equal(next.version,5)
  const stale={...old,id:'accept',action:'approve',recipients,confirm:true} as const
  assert.throws(()=>advance(db,b,id,stale),VersionConflict)
  const current={...stale,version:5,digest:next.digest}
  const result=advance(db,b,id,current)
  assert.equal(result.stage,'approved')
  assert.equal(inspect(db,a,id,5).approval,result.approval)
  assert.deepEqual(advance(db,b,id,current),result)
  assert.equal(db.prepare('SELECT count(*) n FROM editions').get()?.n,2)
  assert.equal(db.prepare('SELECT count(*) n FROM approvals').get()?.n,1)
  assert.equal(db.prepare('SELECT count(*) n FROM review_event').get()?.n,4)
  assert.match(JSON.stringify(latest(db,a,id).view),/测试组须在12月22日前/)
})
test('058 取消后不可迁移，其他入口留下的确认不能绕过状态限制',async t=>{
  const {db,a,b,id,start}=await setup(t)
  const old={version:4,digest:start.digest}
  const first=advance(db,a,id,{...old,id:'open',action:'submit'})
  const body={confirm:true,recipients,digest:start.digest} as const
  approve(db,b,first.comment,{...body,assignment:first.assignment})
  assert.throws(()=>deliver(db,a,id,body),ReportDenied)
  advance(db,a,id,{...old,id:'stop',action:'cancel'})
  assert.equal(status(db,id)?.stage,'cancelled')
  assert.throws(()=>advance(db,b,id,{...old,id:'accept',action:'approve',confirm:true,recipients}),InvalidRequest)
  assert.throws(()=>deliver(db,a,id,body),ReportDenied)
  assert.throws(()=>move('approved','return'),InvalidRequest)
  assert.throws(()=>move('pending','supply'),InvalidRequest)
})
test('058 记录事件失败时，待办、评论和状态一并回滚',async t=>{
  const {db,a,id,start}=await setup(t)
  db.exec(`CREATE TRIGGER fault BEFORE INSERT ON review_event
    BEGIN SELECT RAISE(ABORT,'模拟记账失败'); END`)
  assert.throws(()=>advance(db,a,id,{id:'open',action:'submit',version:4,digest:start.digest}),/模拟记账失败/)
  assert.equal(status(db,id),undefined)
  for(const table of ['comments','assignments','review_event'])
    assert.equal(db.prepare('SELECT count(*) n FROM '+table).get()?.n,0)
})
