import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { selectModel, build } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { prepare } from '../../src/context.ts'
import { bounded, breakdown, reserve } from '../../src/context-window.ts'
import { properties } from '../../src/tokenizer.ts'
import { revoke } from '../../src/revisions.ts'
import { scene, request, read, chen } from '../040/sample.ts'

const db=await scene()
const card=selectModel()
try {
  await withModel(card,async readyMs=>{
    const {window,template}=await properties()
    assert.equal(window,2048)
    const plan=await prepare(db,request,read)
    const costs=await breakdown(plan.turn)
    const minimum=costs.reduce((sum,c)=>sum+c.tokens,0)
    const rows=[]
    for (const repeats of [0,4,32]) {
      for(const mode of ['direct','budget'] as const) {
        const result=await bounded(db,plan,mode,repeats,window)
        assert.equal(result.cost.required,minimum)
        rows.push(result)
        if (result.calls) {
          assert.ok(result.tokens+reserve<=window)
          assert.equal(result.usage.input,result.tokens)
          assert.equal(result.usage.truncated,false)
          const q=result.response.messages.at(-1)!
          assert.equal(q.content,plan.turn.question.content)
          assert.match(result.response.markdown,/测试组 · 期限：12月22日前 \[M1\]/)
          assert.match(result.response.markdown,/MIN:1:2:line:61:90/)
        } else assert.equal(mode,'direct')
      }
    }
    assert.deepEqual(rows.map(r=>r.calls),[1,1,1,1,0,1])
    const cutoff=minimum+reserve-1
    const stopped=[]
    for (const mode of ['direct','budget'] as const) {
      const result=await bounded(db,plan,mode,4,cutoff)
      assert.equal(result.calls,0)
      assert.match(result.error,/缩小任务范围/)
      stopped.push(result)
    }
    const other=await prepare(db,{...request,scope:chen},read)
    assert.equal(other.style,'明细')
    const switched=await bounded(db,other,'budget',4,window)
    assert.equal(switched.calls,1)
    assert.doesNotMatch(JSON.stringify(switched.response.messages),/这周只讨论|摘要|运维/)
    revoke(db,'MIN')
    await assert.rejects(bounded(db,plan,'budget',4,window),/证据或偏好已变化/)
    const removed=await bounded(db,await prepare(db,request,read),'budget',4,window)
    assert.equal(removed.calls,1)
    assert.doesNotMatch(JSON.stringify(removed.response.messages)+removed.response.markdown,/测试组|12月22日|MIN:1/)
    assert.match(removed.response.markdown,/交样责任：未核实/)
    const templateHash=createHash('sha256').update(template).digest('hex')
    const record={card,build,readyMs,window,reserve,templateHash,costs,rows,stopped,switched,removed}
    mkdirSync('.local',{recursive:true})
    writeFileSync('.local/context-window.json',JSON.stringify(record,null,2))
    console.table(costs)
    console.table([...rows,...stopped].map(r=>({
      mode:r.mode,n:r.repeats,limit:r.window,full:r.cost.full,calls:r.calls,
      sent:r.calls?r.tokens:0,decision:r.calls?r.response.errors.join(','):r.error
    })))
    console.log('WINDOW PASS',minimum,cutoff)
  })
} finally {db.close()}
