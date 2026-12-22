import test from 'node:test'
import assert from 'node:assert/strict'
import { compare,grade,rank } from '../lessons/064/compare.ts'
import { single } from '../src/single-route.ts'
import { runContext } from '../src/inquiry-run.ts'
import type { Engine } from '../src/application.ts'
import { samples } from '../lessons/063/sample.ts'

const fixture:Engine={mode:'fixed',invoke:async(messages,options)=>{
  const schema=options.schema as {properties:Record<string,{enum:string[]}>}
  const props=schema.properties
  const data=JSON.stringify(messages)
  const values={count:12,owner:data.includes('测试组须在')||data.includes('numbers')?'测试组':'未核实',reason:'未核实'}
  const answer=props.tool?{tool:props.tool.enum[0]}:props.accept?{accept:true}:
    Object.fromEntries(Object.entries(values).filter(([k])=>k in props))
  return {content:JSON.stringify(answer),finish:'stop',usage:{prompt_tokens:96,completion_tokens:20}}
}}
const measure=async()=>96

test('064 三题三路同材料，错误交付和漏运行不能靠速度补偿',async()=>{
  const rows=await compare(fixture,measure)
  assert.equal(rows.length,9)
  assert.ok(rows.every(r=>r.pass&&r.queries===2))
  assert.equal(rank(rows)[0].route,'fixed')
  assert.throws(()=>rank(rows.slice(1)),/九次/)
  const first=rows[0]
  assert.ok(first.result.status==='review')
  first.result.report.lines[0]='本周首次完成11项。'
  const wrong=grade('complete',first.result,first.calls)
  assert.equal(wrong.badReport,true)
  Object.assign(first,wrong)
  first.ms=0
  assert.equal(rank(rows).at(-1)?.eligible,false)
  first.fingerprint='changed'
  assert.throws(()=>rank(rows),/配对/)
})

test('064 单角色提前停止不开放后续工具',async()=>{
  const run=runContext(samples().complete,{mode:'fixed',invoke:async()=>({
    content:'{"tool":"stop"}',finish:'stop',usage:{prompt_tokens:96,completion_tokens:5}
  })},measure)
  assert.equal((await single(run)).status,'blocked')
  assert.deepEqual(run.tools,[])
})
