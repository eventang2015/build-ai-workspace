import test from 'node:test'
import assert from 'node:assert/strict'
import { scene, read, request, chen, addConflict } from '../lessons/040/sample.ts'
import { execute, inspect, prepare, render } from '../src/context.ts'
import { assemble } from '../src/budget.ts'
import { formatSession } from '../src/format.ts'
import { revoke } from '../src/revisions.ts'

test('040 按字段选择来源，本次覆盖长期，不继承他人的历史',async()=>{
  const db=await scene()
  try {
    const saved=await prepare(db,request,read)
    const override=await prepare(db,{...request,once:'明细'},read)
    assert.equal(saved.style,'摘要')
    assert.equal(override.style,'明细')
    assert.equal((await prepare(db,request,read)).style,'摘要')
    assert.ok(override.audit.some(row=>row.decision.includes('覆盖已存摘要')))
    assert.equal(saved.turn.history.length,1)
    assert.doesNotMatch(JSON.stringify(assemble(saved.turn)),/运维|陈的|已经完成了|已延期|D v1/)
    assert.doesNotMatch(render(saved),/联调仍在/)
    assert.match(render(override),/联调仍在/)
    const switched=await prepare(db,{...request,scope:chen},read)
    assert.equal(switched.turn.history.length,0)
    assert.equal(switched.style,'明细')
    await assert.rejects(prepare(db,{...request,scope:{user:'林',project:'OPS'}},async()=>assert.fail()),/PAY/)
  } finally {db.close()}
})

test('040 两份现行材料同权冲突，禁止采信单边，无依据则未核实',async()=>{
  const db=await scene()
  try {
    await addConflict(db)
    const plan=await prepare(db,request,read)
    assert.equal(plan.evidence.conflict,true)
    const bad=JSON.stringify({...plan.facts,owner:'测试组',due:'12月22日前',source:'M1'})
    assert.deepEqual(inspect(plan,bad,'stop'),['owner','due','source'])
    assert.deepEqual(inspect(plan,JSON.stringify({...plan.facts,...plan.evidence.claim}),'stop'),[])
    assert.deepEqual(inspect(plan,bad,'length'),['未完整生成'])
    assert.match(render(plan),/待核实 · 期限：待核实 \[M1、M2\]/)
    revoke(db,'JOINT')
    const one=await prepare(db,request,read)
    assert.equal(one.evidence.claim.owner,'测试组')
    revoke(db,'MIN')
    const none=await prepare(db,request,read)
    assert.equal(none.evidence.claim.owner,'未核实')
    assert.doesNotMatch(render(none),/测试组|联调组|M1/)
  } finally {db.close()}
})

test('040 发送前偏好失效为零调用，生成时撤权拒交，版本更新丢弃迟到结果',async()=>{
  const db=await scene()
  try {
    const before=await prepare(db,request,read)
    const prefs=formatSession(db,request.scope)
    prefs.requestForget()
    prefs.decide(true)
    await assert.rejects(execute(db,before,async()=>assert.fail('不应发送')),/证据或偏好/)
    const answer={content:'{}',finish:'stop',usage:{}}
    const next=await prepare(db,request,read)
    await assert.rejects(execute(db,next,async()=>{
      revoke(db,'MIN')
      return answer
    }),/证据或偏好/)
    let newer=false
    const late=await prepare(db,request,async action=>{
      const row=await read(action)
      return newer && row && !Array.isArray(row)?{...row,version:3}:row
    })
    await assert.rejects(execute(db,late,async()=>{newer=true;return answer}),/工单已变化/)
  } finally {db.close()}
})

test('040 两轮原答分别复算，逐条核对最终引文与消息，不用成稿代替模型成绩',async()=>{
  const {readFileSync}=await import('node:fs')
  for(const name of ['first','observed']) {
    const db=await scene()
    try {
      const {rows}=JSON.parse(readFileSync('lessons/040/'+name+'.json','utf8'))
      assert.deepEqual(rows.map((r:{id:string})=>r.id),['saved','override','conflict','removed'])
      for (const row of rows) {
        if (row.id==='conflict') await addConflict(db)
        if (row.id==='removed') {revoke(db,'MIN');revoke(db,'JOINT')}
        const plan=await prepare(db,{...request,once:row.id==='saved'?undefined:'明细'},read)
        if(name==='observed') assert.deepEqual(row.messages,assemble(plan.turn))
        assert.deepEqual(row.errors,inspect(plan,row.content,row.finish))
        assert.equal(render(plan),row.markdown)
        assert.deepEqual(row.audit,plan.audit)
      }
    } finally {db.close()}
  }
})
