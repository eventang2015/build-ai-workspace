import assert from 'node:assert/strict'
import { openTeam, login } from '../../src/team.ts'
import { initEditions, freezeReport } from '../../src/editions.ts'
import { initChanges } from '../../src/wording.ts'
import { comment, assign } from '../../src/review.ts'
import { taskService } from '../../src/tasks.ts'
import { prepareFiles } from '../../src/selection.ts'
import { openVectors, fingerprint } from '../../src/vector.ts'
import { createHash } from 'node:crypto'
import { approve, effective } from '../../src/approval.ts'
import { initSharing, deliver, recipients } from '../../src/sharing.ts'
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
  const mark = comment(db,lin,id,4,{block:'sources',body:'请核对范围和时点。'}).id
  const assignment = assign(db,lin,mark,'陈').id
  const body = {digest:base.digest,recipients,confirm:true}
  const decision = approve(db,chen,mark,{...body,assignment})
  assert.equal(effective(db,base.item,base.digest),decision.id)
  const empty = () => {
    assert.equal(db.prepare('SELECT count(*) n FROM deliveries').get().n,0)
    assert.equal(db.prepare('SELECT count(*) n FROM inbox').get().n,0)
  }
  const changed = {...body,recipients:recipients.slice(1)}
  assert.throws(()=>deliver(db,lin,id,changed),InvalidRequest)
  empty()
  console.log('变更名单，交付 0 收件 0')
  const draft = structuredClone(base.item)
  const digest = item => createHash('sha256').update(JSON.stringify(item)).digest('hex')
  assert.equal(digest(draft),body.digest)
  draft.sections[0].facts[0].ref.version++
  const statements = item => item.sections.flatMap(s=>s.facts.map(f=>f.text))
  assert.deepEqual(statements(draft),statements(base.item))
  assert.notEqual(digest(draft),body.digest)
  assert.equal(effective(db,draft,digest(draft)),null)
  assert.throws(()=>deliver(db,lin,id,{...body,digest:digest(draft)}),InvalidRequest)
  empty()
  console.log('变更依据，交付 0 收件 0')
  const receipt = deliver(db,lin,id,body)
  assert.ok(receipt.id)
  assert.equal(db.prepare('SELECT count(*) n FROM deliveries').get().n,1)
  assert.equal(db.prepare('SELECT count(*) n FROM inbox').get().n,6)
  console.log('原请求，交付 1 收件 6')
} finally { db.close() }
