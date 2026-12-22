import test from 'node:test'
import assert from 'node:assert/strict'
import { assemble, type Counter } from '../src/budget.ts'
import { prepare } from '../src/context.ts'
import { bounded, fit, reserve, uniqueTopics } from '../src/context-window.ts'
import { revoke } from '../src/revisions.ts'
import { scene, read, request, addConflict } from '../lessons/040/sample.ts'

const length:Counter=async messages=>messages.reduce((n,m)=>n+1+m.content.length,0)
test('041 只保留最近一次完全重复的话题，客服交接不能合并不同编号',()=>{
  const pair=(id:string):Parameters<typeof uniqueTopics>[0][number]=>[
    {role:'user',content:id},{role:'assistant',content:'请查记录'}
  ]
  const a=pair('CS-1')
  const b=pair('CS-2')
  assert.deepEqual(uniqueTopics([a,b,a]),[b,a])
})

test('041 精确卡边界，两份冲突证据和引文原样保留，少一个位置零生成',async()=>{
  const db=await scene()
  try {
    await addConflict(db)
    const plan=await prepare(db,request,read)
    const boundary=reserve+await length(assemble(plan.turn,[]))
    let calls=0
    const send=async()=>{
      calls++
      return {content:JSON.stringify({...plan.facts,...plan.evidence.claim}),finish:'stop',usage:null}
    }
    const ok=await bounded(db,plan,'budget',2,boundary,length,send)
    assert.equal(ok.calls,1)
    assert.equal(ok.tokens+reserve,boundary)
    assert.deepEqual(ok.response.messages,assemble(plan.turn,[]))
    assert.match(ok.response.markdown,/待核实 \[M1、M2\]/)
    for (const mode of ['direct','budget'] as const) {
      const stopped=await bounded(db,plan,mode,2,boundary-1,length,send)
      assert.equal(stopped.calls,0)
      assert.match(stopped.error,/缩小任务范围/)
    }
    assert.equal(calls,1)
    const result=await fit(plan.turn,[],'direct',boundary,length)
    assert.match(result.error??'',/直接拼接超限/)
  } finally {db.close()}
})

test('041 测量中撤掉附件，拒绝旧拼接，测量中撤掉必需来源也不会生成',async()=>{
  for (const id of ['REQ','MIN']) {
    const db=await scene()
    try {
      const plan=await prepare(db,request,read)
      let changed=false
      const measure:Counter=async messages=>{
        if (!changed) {revoke(db,id);changed=true}
        return length(messages)
      }
      await assert.rejects(bounded(db,plan,'direct',1,10000,measure,async()=>assert.fail('不应生成')),
        id==='REQ'?/附件已变更/:/证据或偏好/)
    } finally {db.close()}
  }
})

test('041 复算真实请求与预留，逐行确认撤权前后采用及模型错误',async()=>{
  const {default:t}=await import('../lessons/041/observed.json',{with:{type:'json'}})
  const {selectModel,build}=await import('../scripts/local.ts')
  const {inspect,render}=await import('../src/context.ts')
  const {chen}=await import('../lessons/040/sample.ts')
  const db=await scene()
  try {
    assert.deepEqual(t.card,selectModel())
    assert.equal(t.build,build)
    assert.equal(t.reserve,reserve)
    assert.equal(t.window,2048)
    const min=t.costs.reduce((sum,c)=>sum+c.tokens,0)
    assert.deepEqual(t.rows.map(r=>r.calls),[1,1,1,1,0,1])
    for(const r of [...t.rows,t.switched,t.removed]) {
      assert.equal(r.cost.required+r.cost.history+r.cost.attachments,r.cost.full)
      if (!r.calls) {
        assert.ok(r.cost.full+reserve>r.window)
        assert.equal(r.response,undefined)
        continue
      }
      if (r===t.removed) revoke(db,'MIN')
      const plan=await prepare(db,r===t.switched?{...request,scope:chen}:request,read)
      assert.ok(r.response && r.usage && r.tokens)
      assert.equal(r.tokens,r.usage.input)
      assert.ok(r.tokens+reserve<=r.window)
      assert.equal(r.response.finish,'stop')
      assert.deepEqual(r.response.messages.at(-1),plan.turn.question)
      assert.deepEqual(r.response.errors,inspect(plan,r.response.content,r.response.finish))
      assert.equal(r.response.markdown,render(plan))
    }
    for(const stopped of t.stopped) {
      assert.equal(stopped.calls,0)
      assert.equal(stopped.window,min+reserve-1)
    }
  } finally {db.close()}
})
