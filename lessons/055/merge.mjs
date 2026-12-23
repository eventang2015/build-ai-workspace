import assert from 'node:assert/strict'
import { openTeam, login } from '../../src/team.ts'
import { initEditions, freezeReport } from '../../src/editions.ts'
import { initChanges, latest } from '../../src/wording.ts'
import { comment, assign, initReviews, anchor, edit, EditConflict } from '../../src/review.ts'
import { taskService } from '../../src/tasks.ts'
import { prepareFiles } from '../../src/selection.ts'
import { openVectors, fingerprint } from '../../src/vector.ts'

// 固定向量和回答，只检查应用流程。
const encode = async()=>({model:fingerprint,values:Float32Array.of(1,...Array(511).fill(0))})
const db = openTeam(':memory:',openVectors)
try {
  initEditions(db)
  initChanges(db)
  initReviews(db)
  await prepareFiles(db,encode)
  const [lin,chen] = ['author','member'].map(handle=>login(db,{handle}).token)
  const submit = taskService(db,{mode:'fixed',invoke:async(_,{schema})=>({
    content:schema?'{"done":2,"blocked":["PAY-103"]}':'本周首次完成12项。',usage:null,finish:'fixed'
  })},encode)
  const {id} = await submit(lin,'review',{project:'PAY',documents:['KEEP']})
  const base = freezeReport(db,lin,id,{note:'依据本期事件、工单和资料整理。'})
  const mark = comment(db,lin,id,4,{block:'sources',body:'请核对范围和时点。'}).id
  const assignment = assign(db,lin,mark,'陈').id
  const a = '按截止时点已知的事件、工单和资料整理。'
  const b = '依据事件、工单和已选范围内的资料整理。'
  assert.equal(edit(db,lin,id,4,{base:base.digest,note:a}).version,5)
  assert.throws(()=>edit(db,chen,id,4,{base:base.digest,note:b}),EditConflict)
  const current = latest(db,lin,id)
  assert.equal(current.item.note,a)
  console.log('冲突',base.item.note,'已存',current.item.note,'未存',b)
  const note = '按截止时点已知的事件、工单和已选范围内的资料整理。'
  assert.equal(edit(db,lin,id,5,{base:current.digest,note}).version,6)
  const next = comment(db,lin,id,6,{block:'sources',body:'请再读时点和资料范围。'}).id
  assert.notEqual(assign(db,lin,next,'陈').id,assignment)
  const reviewed = anchor(db,chen,next)
  assert.equal(reviewed.version,6)
  assert.match(reviewed.note,/截止时点已知/)
  assert.match(reviewed.note,/已选范围/)
  assert.equal(anchor(db,chen,mark).version,4)
  assert.equal(anchor(db,chen,mark).digest,base.digest)
  console.log('重读 v6',reviewed.note,'旧锚点 v4')
} finally { db.close() }
