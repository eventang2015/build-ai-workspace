// 分开核验一份已撤回的交付记录和一个全新的补证任务。
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { openEncoder } from '../../encoder/runtime.mjs'
import { complete } from '../../src/model.ts'
import { openVectors } from '../../src/vector.ts'
import { prepareFiles } from '../../src/selection.ts'
import { openTeam,login } from '../../src/team.ts'
import { taskService } from '../../src/tasks.ts'
import { initEditions,freezeReport } from '../../src/editions.ts'
import { initChanges,differences,latest,VersionConflict,blocks } from '../../src/wording.ts'
import { initSharing,inspect,recipients } from '../../src/sharing.ts'
import { comment,assign } from '../../src/review.ts'
import { approve } from '../../src/approval.ts'
import { advance,findMinute } from '../../src/workflow.ts'
import { initComparison,comparison } from '../../src/comparison.ts'

const { proof } = JSON.parse(readFileSync('.local/graduate.json','utf8'))
const quote = 'PAY-103。测试组须在12月22日前提供脱敏回调样本。'
const ref = { id:'MIN', version:1, locator:'minutes.pdf 第 2 页' }
const source = proof.risk.report.sources.findIndex(r=>r.id==='MIN')
assert.ok(source >= 0)
assert.deepEqual(proof.risk.report.sources[source],ref)
assert.equal(proof.risk.report.lines[source], quote+' [MIN v1]')
assert.equal(proof.risk.digest,proof.original.digest)
assert.equal(proof.receipt.task,proof.risk.task)
assert.equal(proof.receipt.version,5)
assert.equal(proof.receipt.digest,proof.revised.digest)
assert.match(proof.revised.view.references[4],/^\[5\] MIN v1 · minutes\.pdf · 第 1 页/)
assert.ok(!proof.revised.bindings.some(b=>b.refs.some(r=>r.id==='MIN' && r.locator.includes('第 2 页'))))
assert.doesNotMatch(JSON.stringify(proof.revised.view.blocks),/测试组须|12月22日/)
console.log('原任务',proof.risk.task,'v5 交样约定未入稿')

async function exercise(db, encode, model) {
  await prepareFiles(db,encode)
  initEditions(db)
  initSharing(db)
  initChanges(db)
  initComparison(db)
  const author=login(db,{handle:'author'}).token
  const reviewer=login(db,{handle:'member'}).token
  const submit=taskService(db,model,encode)
  const {id}=await submit(author,'independent',{project:'PAY',documents:['MIN']})
  assert.notEqual(id,proof.risk.task)
  const v4=freezeReport(db,author,id,{note:'据本期事件、工单和资料编写。'})
  const mark=comment(db,author,id,4,{block:'risk',body:'请核对交样依据'}).id
  const prior=approve(db,reviewer,mark,{
    assignment:assign(db,author,mark,'陈').id, digest:v4.digest,recipients,confirm:true
  })
  for(const action of ['request','load','save']) comparison(db,author,id,{action,base:v4.digest})
  const v5=latest(db,author,id)
  assert.deepEqual(differences(v4.item,v5.item),['completed'])
  const base={version:5,digest:v5.digest}
  advance(db,author,id,{...base,id:'submit',action:'submit'})
  advance(db,reviewer,id,{...base,id:'back',action:'return',reason:'请补入原始交样约定'})
  const fact=findMinute(db,author,'MIN')
  assert.deepEqual(fact,{text:quote,ref})
  advance(db,author,id,{...base,id:'add',action:'supply',document:'MIN'})
  const v6=latest(db,author,id)
  assert.equal(v6.item.version,6)
  assert.deepEqual(differences(v5.item,v6.item),['risk'])
  assert.deepEqual(blocks(v6.item).get('risk').facts,[...blocks(v5.item).get('risk').facts,fact])
  const line=v6.view.blocks.find(b=>b.title==='风险').lines.find(s=>s.startsWith(quote))
  const number=Number(line?.match(/\[(\d+)\]$/)?.[1])
  assert.equal(v6.view.references[number-1],'['+number+'] MIN v1 · '+ref.locator)
  assert.match(JSON.stringify(v6.view.blocks),/延期原因未核实/)
  assert.equal(inspect(db,author,id,6).approval,null)
  const accept={...base,id:'confirm',action:'approve',recipients,confirm:true}
  assert.throws(()=>advance(db,reviewer,id,accept),VersionConflict)
  const approved=advance(db,reviewer,id,{...accept,version:6,digest:v6.digest})
  assert.ok(approved.approval)
  assert.notEqual(approved.approval,prior.id)
  assert.equal(inspect(db,author,id,6).approval,approved.approval)
  assert.equal(db.prepare('SELECT COUNT(*) n FROM deliveries').get().n,0)
  return {id, prior:prior.id, v5:v5.view, v6:v6.view, fact, line, approval:approved.approval}
}

const folder=mkdtempSync('.local/supplement-')
const card=selectModel()
await withModel(card,async()=>{
  const encoder=await openEncoder()
  try {
    const db=openTeam(join(folder,'test.sqlite'),openVectors)
    try {
      const calls=[]
      const result=await exercise(db,encoder.encode,{mode:'qwen',invoke:async(messages,options)=>{
        const reply=await complete(messages,options)
        calls.push({messages,reply})
        return reply
      }})
      assert.equal(calls.length,2)
      writeFileSync(join(folder,'result.json'),JSON.stringify({result,calls},null,2))
      console.log('SUPPLEMENT PASS',result.id,'v6',result.line,'重审通过，零交付',folder)
    } finally {db.close()}
  } finally {await encoder.close()}
})
