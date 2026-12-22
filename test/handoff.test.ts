import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import passages from '../lessons/027/passages.json' with {type:'json'}
import { binding, supplement, verify } from '../src/handoff.ts'

const original = JSON.parse(readFileSync('lessons/027/observed.json','utf8'))
test('027 成员和日期同时出现也不代表承担任务',() => {
  assert.deepEqual(binding(passages[0]),{owner:'测试组',due:'12月22日前',source:'M1'})
  for (const passage of [undefined,passages[1],{...passages[0],text:passages[0].text.replace('须','无需')}]) {
    assert.deepEqual(binding(passage),{owner:'未核实',due:'未核实',source:'无'})
  }
})
test('027 错误原答不进入交付，撤走依据保留阻塞',async () => {
  const wrong = async () => JSON.stringify({blocked:'PAY-101',owner:'测试组',due:'12月22日前',source:'M1'})
  for (const input of [passages[1],undefined]) {
    const result = await supplement(original.markdown,input,wrong)
    assert.deepEqual(result.errors,['blocked','owner','due','source'])
    assert.match(result.markdown,/阻塞编号：PAY-103/)
    assert.match(result.markdown,/交样责任：未核实 · 期限：未核实/)
    assert.doesNotMatch(result.markdown,/测试组|22日|M1/)
  }
})
test('027 项目错配或不是当前阻塞单先停，未知内容不发模型',async () => {
  const never = async () => assert.fail('不应发起请求')
  await assert.rejects(supplement(original.markdown,{...passages[0],project:'OPS'},never),/未批准/)
  await assert.rejects(supplement('阻塞编号：无',passages[0],never),/阻塞记录/)
})
test('027 复查原答与引文，迁移到另一负责组且保留“前”',async () => {
  assert.deepEqual(original.choices,passages)
  assert.equal(original.results.length,3)
  for (const [i,r] of original.results.entries()) {
    const replay = await supplement(original.markdown,passages[i],async () => r.raw)
    assert.deepEqual(replay.messages,r.messages)
    assert.deepEqual(replay.errors,r.errors)
    assert.equal(replay.markdown,r.markdown)
  }
  assert.deepEqual(original.results[0].errors,['due','source'])
  const changed = {id:'M3',project:'PAY',text:'PAY-103。运营组须在12月9日前提供脱敏回调样本。'}
  assert.deepEqual(verify(changed,JSON.stringify({blocked:'PAY-103',owner:'运营组',due:'12 月 9 日前',source:'M3'})),[])
})
