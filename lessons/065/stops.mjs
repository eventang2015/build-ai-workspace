import { permission } from '../../src/snapshot.ts'
import assert from 'node:assert/strict'
import { openTeam, login, logout, LoginRequired, MissingTask } from '../../src/team.ts'
import { initEditions, freezeReport } from '../../src/editions.ts'
import { initChanges } from '../../src/wording.ts'
import { taskService, readTask } from '../../src/tasks.ts'
import { prepareFiles } from '../../src/selection.ts'
import { openVectors, fingerprint } from '../../src/vector.ts'
import { initSharing } from '../../src/sharing.ts'
import { ReportDenied } from '../../src/errors.ts'

// 固定向量和回答，只检查应用流程。
const encode = async()=>({model:fingerprint,values:Float32Array.of(1,...Array(511).fill(0))})
const db = openTeam(':memory:',openVectors)
try {
  initEditions(db)
  initChanges(db)
  initSharing(db)
  await prepareFiles(db,encode)
  const [lin,chen] = ['author','member'].map(handle=>login(db,{handle}).token)
  const submit = taskService(db,{mode:'fixed',invoke:async(_,{schema})=>({
    content:schema?'{"done":2,"blocked":["PAY-103"]}':'本周首次完成12项。',usage:null,finish:'fixed'
  })},encode)
  const {id} = await submit(lin,'review',{project:'PAY',documents:['KEEP']})
  freezeReport(db,lin,id,{note:'依据本期事件、工单和资料整理。'})
  const read = () => readTask(db,lin,id)
  assert.ok(read().draft)
  assert.throws(()=>readTask(db,chen,id),MissingTask)
  console.log('陈读林的任务 → 归属')
  db.prepare('DELETE FROM memberships WHERE user=? AND project=?').run('林','PAY')
  assert.throws(read,e=>e instanceof ReportDenied && e.message==='没有项目权限')
  console.log('退出项目 → 成员')
  db.prepare('INSERT INTO memberships VALUES(?,?)').run('林','PAY')
  assert.ok(read().draft)
  const subject = {user:'林',project:'PAY'}
  permission(db,subject,'KEEP',1,false)
  assert.throws(read,e=>e instanceof ReportDenied && e.message==='私稿依据已失效')
  console.log('撤掉 KEEP → 材料')
  permission(db,subject,'KEEP',1,true)
  assert.ok(read().draft)
  logout(db,lin)
  assert.throws(read,LoginRequired)
  console.log('退出登录 → 会话')
} finally {db.close()}
