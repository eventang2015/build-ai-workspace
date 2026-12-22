import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pack, actual, runTurn, type Turn } from '../src/budget.ts'
import { Conversations } from '../src/chat.ts'

const sample: Turn = {
  system:{role:'system',content:'规则'},
  history:[[{role:'user',content:'旧问'},{role:'assistant',content:'旧答'}]],
  question:{role:'user',content:'CS-7 负责人？'}
}
test('017 等号可发，多一个时整轮丢弃，不能容纳当前题则零生成', async () => {
  const measure = async (messages: unknown[]) => messages.length * 10
  assert.equal((await pack(sample,50,10,measure)).tokens,40)
  const cut = await pack(sample,49,10,measure)
  assert.equal(cut.dropped,1)
  assert.deepEqual(cut.messages,[sample.system,sample.question])
  const stop = await runTurn(sample,29,10,measure,async () => assert.fail('不应生成'))
  assert.equal(stop.calls,0)
  assert.equal(stop.plan.error,'必需项超限')
  await assert.rejects(pack(sample,50,-1,measure),/正整数/)
})
test('017 用量和停止原因允许未知，零和截断单列', () => {
  assert.deepEqual(actual(undefined,undefined),{input:null,output:null,truncated:null})
  assert.deepEqual(actual({prompt_tokens:40,completion_tokens:0},'length'),{input:40,output:0,truncated:true})
  assert.deepEqual(actual({prompt_tokens:-1,completion_tokens:'6'},'stop'),{input:null,output:null,truncated:false})
})
test('017 复算真实测量，预算不等于实际用量', () => {
  const {window,reserve,results} = JSON.parse(readFileSync('lessons/017/observed.json','utf8'))
  const [fit,over,blocked] = results
  assert.equal(fit.full + reserve,window)
  assert.equal(over.full + reserve,window+1)
  for (const run of [fit,over]) {
    assert.equal(run.input,run.plan.tokens)
    assert.equal(run.raw,'PAY-103')
    assert.ok(run.output < reserve && !run.truncated)
  }
  assert.ok(blocked.plan.minimum + reserve > window)
  assert.equal(blocked.calls,0)
})
test('017 对话丢弃旧轮后，仍保留本会话追问指向的编号', async () => {
  const dialogs = new Conversations()
  const session = {user:'A',topic:'1'}
  const budget = {window:130, measure:async (messages: unknown[]) => messages.length}
  await dialogs.ask(session,'blocked',async () => '无',budget)
  const next = await dialogs.ask(session,'owner',async () => '未知',budget)
  assert.equal(next.dropped,1)
  assert.match(next.messages[1].content,/PAY-103/)
  await assert.rejects(dialogs.ask(session,'owner',async () => assert.fail(),{...budget,window:129}),/必需项超限/)
})
