import { initDownloads, downloads, policyVersion } from '../../src/downloads.ts'
import { initAccess } from '../../src/access.ts'
import { exportWord } from '../../workbench/word.mjs'
import assert from 'node:assert/strict'
import { openTeam, login } from '../../src/team.ts'
import { initEditions, freezeReport } from '../../src/editions.ts'
import { initChanges } from '../../src/wording.ts'
import { taskService } from '../../src/tasks.ts'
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
  const other = await submit(chen,'second',{project:'PAY',documents:['KEEP']})
  freezeReport(db,chen,other.id,{note:'核对工单、事件和资料。'})
  initAccess(db)
  db.exec("UPDATE project_rights SET role='writer' WHERE user='陈' AND project='PAY'")
  db.exec("INSERT INTO export_rights VALUES('PAY','陈')")
  db.exec('CREATE TABLE tenant_identity(id INTEGER PRIMARY KEY)')
  initDownloads(db)
  const policy = downloads(db)
  const pair = [[lin,id],[chen,other.id]]
  const pending = await Promise.all(pair.map(async ([token,task])=>{
    const ticket = policy.begin(token,task,'old')
    const bytes = await exportWord(db,token,task,4)
    assert.ok(bytes.length>0)
    return {ticket,bytes}
  }))
  db.prepare("INSERT INTO document_rules VALUES(?,4,'user','林','export','deny')").run(id)
  assert.ok(pending.every(r=>r.ticket.revision<policyVersion(db)))
  const sent = []
  for (const [i,{ticket,bytes}] of pending.entries()) {
    assert.throws(()=>policy.send(pair[i][0],ticket,()=>sent.push(bytes.length)),ReportDenied)
    assert.throws(()=>policy.begin(...pair[i],'old'),ReportDenied)
  }
  assert.equal(sent.length,0)
  assert.throws(()=>policy.begin(lin,id,'new'),ReportDenied)
  const next = policy.begin(chen,other.id,'new')
  const fresh = await exportWord(db,chen,other.id,4)
  policy.send(chen,next,()=>sent.push(fresh.length))
  assert.deepEqual(sent,[fresh.length])
  console.log('旧请求均停止，陈误拒 1 次。新请求仅陈可发',sent)
} finally { db.close() }
