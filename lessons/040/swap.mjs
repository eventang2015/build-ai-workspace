import assert from 'node:assert/strict'
import { selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { complete } from '../../src/model.ts'
import { execute, prepare } from '../../src/context.ts'
import { scene, request, read, addConflict } from './sample.ts'

const db = await scene()
try {
  await addConflict(db)
  const plan = await prepare(db,{...request,once:'明细'},read)
  const expected = plan.evidence.refs
  assert.equal(expected.length,2)
  assert.equal(plan.evidence.conflict,true)
  await withModel(selectModel(),async () => {
    for (const reverse of [false,true]) {
      const result = await execute(db,plan,async (messages,options)=>{
        const sent = structuredClone(messages)
        const last = sent.at(-1)
        const question = JSON.parse(last.content)
        if (reverse) question.交样材料.reverse()
        assert.deepEqual(question.交样材料,reverse?[...expected].reverse():expected)
        assert.equal(question.详略,'明细')
        last.content = JSON.stringify(question)
        console.table(question.交样材料)
        return complete(sent,options)
      })
      console.log(result.content,result.errors,result.markdown)
      assert.match(result.markdown,/交样责任：待核实 · 期限：待核实 \[M1、M2\]/)
      assert.ok(result.markdown.includes(plan.ticket.note))
      for (const {id,key,text} of expected) {
        assert.ok(result.markdown.includes('['+id+'] '+key+' '+text))
      }
    }
  })
  const next = await prepare(db,request,read)
  assert.equal(next.style,'摘要')
  console.log('下一份',next.style)
} finally { db.close() }
