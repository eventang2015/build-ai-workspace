import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { execute, prepare } from '../../src/context.ts'
import { scene, request, read, addConflict } from './sample.ts'

const db=await scene()
try {
  await withModel(selectModel(),async readyMs=>{
    const rows=[]
    for(const id of ['saved','override','conflict','removed']) {
      if (id==='conflict') await addConflict(db)
      if (id==='removed') db.exec("UPDATE sources SET active=0 WHERE id IN ('MIN','JOINT')")
      const plan=await prepare(db,{...request,once:id==='saved'?undefined:'明细'},read)
      console.table(plan.audit)
      const result=await execute(db,plan)
      assert.doesNotMatch(JSON.stringify(result.messages),/已经完成了|已延期|运维|陈的/)
      assert.equal(plan.style,id==='saved'?'摘要':'明细')
      assert.match(result.markdown,/完成数：2 · 阻塞编号：PAY-103 \[D v2\]/)
      if (id==='conflict') {
        assert.match(result.markdown,/交样责任：待核实 · 期限：待核实/)
        assert.equal(plan.evidence.refs.length,2)
      } else if (id==='removed') {
        assert.match(result.markdown,/交样责任：未核实/)
        assert.doesNotMatch(JSON.stringify(result.messages)+result.markdown,/测试组|联调组|12月/)
      } else {
        assert.match(result.markdown,/测试组 · 期限：12月22日前/)
        assert.match(result.markdown,/MIN:1:2:line:61:90/)
      }
      console.log(id,result.content,result.errors,result.markdown)
      rows.push({id,audit:plan.audit,style:plan.style,...result})
    }
    mkdirSync('.local',{recursive:true})
    writeFileSync('.local/contexts.json',JSON.stringify({readyMs,rows},null,2))
    console.log('CONTEXT PASS',rows.length)
  })
} finally {db.close()}
