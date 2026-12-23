import assert from 'node:assert/strict'
import { openTeam, login, KeyConflict } from '../../src/team.ts'
import { initEditions, freezeReport } from '../../src/editions.ts'
import { initChanges, VersionConflict } from '../../src/wording.ts'
import { taskService } from '../../src/tasks.ts'
import { prepareFiles } from '../../src/selection.ts'
import { openVectors, fingerprint } from '../../src/vector.ts'
import { advance, status } from '../../src/workflow.ts'
import { initSharing, recipients } from '../../src/sharing.ts'
import { InvalidRequest } from '../../src/errors.ts'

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
  const base = freezeReport(db,lin,id,{note:'依据本期事件、工单和资料整理。'})
  const v4 = {version:4,digest:base.digest}
  const begin = {...v4,id:'begin',action:'submit'}
  const receipt = advance(db,lin,id,begin)
  advance(db,chen,id,{...v4,id:'back',action:'return',reason:'请补纪要'})
  const proof = {...v4,id:'proof',action:'supply',document:'MIN'}
  const done = advance(db,lin,id,proof)
  const count = table=>db.prepare('SELECT count(*) n FROM '+table+' WHERE task=?').get(id).n
  function show(reason) {
    const rows = [count('editions'),count('review_event')]
    assert.deepEqual(rows,[2,3])
    assert.equal(status(db,id).stage,'resubmitted')
    console.log(reason,'版本和事件',rows)
  }
  assert.deepEqual(advance(db,lin,id,proof),done)
  show('复用 '+done.stage)
  assert.throws(()=>advance(db,lin,id,{...proof,action:'cancel'}),KeyConflict)
  show('同号异参')
  const next = {...proof,id:'again'}
  assert.throws(()=>advance(db,lin,id,next),VersionConflict)
  show('版本过期')
  assert.throws(()=>advance(db,lin,id,{...next,version:5,digest:done.digest}),InvalidRequest)
  show('非法转移')
  assert.deepEqual(advance(db,lin,id,begin),receipt)
  show('旧回执 '+receipt.stage+' 当前 '+status(db,id).stage)
} finally { db.close() }
