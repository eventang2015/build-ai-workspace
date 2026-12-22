import test from 'node:test'
import assert from 'node:assert/strict'
import { samples } from '../lessons/063/sample.ts'
import { multi } from '../lessons/063/roles.ts'
import { runContext } from '../src/inquiry-run.ts'
import { assess } from '../src/risk-case.ts'
import { InvalidRequest } from '../src/errors.ts'

const risk={owner:'测试组',reason:'未核实'}
const accepted=[risk,{count:12},{...risk,count:12},{accept:true}]
function context(packet=samples().complete,answers:unknown[]=accepted) {
  let i=0
  return runContext(packet,{mode:'fixed',invoke:async()=>({
    content:JSON.stringify(answers[i++]),finish:'stop',usage:{prompt_tokens:120,completion_tokens:15}
  })},async()=>120)
}

test('063 四次调用各有独立消息和原文依据，审核助手不能批准错数',async()=>{
  const run=context()
  const result=await multi(run)
  assert.ok(result.status==='review')
  assert.equal(result.report.sources.length,4)
  assert.deepEqual(run.calls.map(c=>c.role),['risk','numbers','writer','reviewer'])
  assert.doesNotMatch(JSON.stringify(run.calls[0].messages),/首次完成|NOW/)
  assert.doesNotMatch(JSON.stringify(run.calls[1].messages),/PAY-103|交样/)
  assert.equal(run.usage(),540)
  const wrong=await multi(context(undefined,[risk,{count:12},{...risk,count:11},{accept:true}]))
  assert.equal(wrong.status,'blocked')
  assert.ok(!('report' in wrong))
  const mistaken=await multi(context(undefined,[{owner:'产品组',reason:'未核实'},{count:12}]))
  assert.equal(mistaken.status,'blocked')
})

test('063 分支隔离、工具次数、缺证、冲突和模拟超时',async()=>{
  const {conflict,missing}=samples()
  const run=context()
  const read=run.permit('risk',['risk'])
  assert.throws(()=>Reflect.apply(read,undefined,['numbers']),InvalidRequest)
  read('risk')
  assert.throws(()=>read('risk'),InvalidRequest)
  const mismatch=await multi(context(conflict))
  assert.ok(mismatch.status==='conflict')
  assert.deepEqual(mismatch.conflicts.map(c=>c.field),['asOf'])
  assert.equal(mismatch.conflicts[0].numbers.ids[0],'NOW')
  assert.deepEqual(mismatch.conflicts[0].risk.ids,['D','MIN','T17-E1'])
  assert.ok(!('report' in mismatch))
  assert.equal((await multi(context(missing))).status,'missing')
  const timeout=await multi(context(),true)
  assert.ok(timeout.status==='timeout')
  assert.equal(timeout.branch,'numbers')
  assert.ok(!('numbers' in timeout)&&!('report' in timeout))
})

test('063 伪造引用、同编号两份材料和原文不符不能生成报告',()=>{
  for(const mutate of ['ref','duplicate','body']) {
    const packet=samples().complete
    if(mutate==='ref') packet.numbers.source.ref.version++
    if(mutate==='duplicate') packet.risk.facts.push(packet.risk.facts[0])
    if(mutate==='body') packet.risk.facts[0].text='自行推测'
    assert.throws(()=>assess(packet),InvalidRequest)
  }
})
