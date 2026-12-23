import assert from 'node:assert/strict'
import { openTeam, login } from '../../src/team.ts'
import { initEditions, freezeReport } from '../../src/editions.ts'
import { initChanges } from '../../src/wording.ts'
import { taskService } from '../../src/tasks.ts'
import { prepareFiles } from '../../src/selection.ts'
import { openVectors, fingerprint } from '../../src/vector.ts'
import { decide } from '../../src/desk-flow.ts'
import { initSharing, recipients } from '../../src/sharing.ts'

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
  const send = (token,input) => decide(db,token,id,input)
  const begin = {...v4,id:'begin',action:'submit'}
  send(lin,begin)
  send(chen,{...v4,id:'return',action:'return',reason:'缺交样约定'})
  const proof = {...v4,id:'proof',action:'supply',document:'MIN'}
  const changed = send(lin,proof)
  assert.deepEqual(send(lin,proof),changed)
  const approval = {id:'pass',version:5,digest:changed.current.digest,action:'approve',confirm:true,recipients}
  const approved = send(chen,approval)
  assert.deepEqual(send(chen,approval),approved)
  const {result,current} = send(lin,begin)
  console.log('旧回执',result.stage,'当前',current.stage)
  assert.equal(result.stage,'pending')
  assert.equal(current.stage,'approved')
  const rows = db.prepare('SELECT operation,result FROM review_event WHERE task=? ORDER BY rowid')
    .all(id).map(row=>({operation:row.operation,...JSON.parse(row.result)}))
  console.table(rows.map(({operation,stage,version,reason,approval})=>({operation,stage,version,reason,approval})))
  assert.deepEqual(rows.map(r=>r.stage),['pending','returned','resubmitted','approved'])
  assert.equal(rows[1].reason,'缺交样约定')
  const versions = db.prepare('SELECT version FROM editions WHERE task=? ORDER BY version').all(id)
  assert.deepEqual(versions.map(r=>r.version),[4,5])
  const approvals = db.prepare('SELECT id FROM approvals WHERE task=?').all(id)
  assert.deepEqual(approvals.map(r=>r.id),[rows[3].approval])
  assert.equal(db.prepare('SELECT count(*) n FROM deliveries WHERE task=?').get(id).n,0)
  console.log(id,'版本 2 批准 1 交付 0')
} finally { db.close() }
