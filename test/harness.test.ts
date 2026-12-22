import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { faults } from '../lessons/021/faults.ts'
import { Temporary } from '../src/harness.ts'
import { weekly } from '../src/loop.ts'
import { localReader } from '../src/tools.ts'

const list = async () => '{"name":"listTickets","args":{"project":"PAY"}}'
test('021 七组注入核对停止原因、业务尝试数和交付',async () => {
  const rows = await faults()
  assert.deepEqual(rows.map(r => [r.id,r.stop,r.reads]),[
    ['hang','总时限已到',1], ['retry','完成',3], ['repeat','五轮上限',5],
    ['cancel','已取消',1], ['denied','denied',0], ['permanent','fault',1],
    ['retry-hang','总时限已到',2]
  ])
  for (const r of rows) assert.equal(!!r.markdown,r.stop === '完成')
})
test('021 临时错误第二次仍失败就停，累计尝试不会超过五次',async () => {
  let reads = 0
  const result = await weekly('agent',async () => {
    reads++
    throw new Temporary()
  },list)
  assert.equal(result.stop,'fault')
  assert.equal(reads,2)
  const real = localReader()
  reads = 0
  const repeat = await weekly('agent',async a => {
    if (++reads % 2 === 1) throw new Temporary()
    return real(a)
  },list)
  assert.equal(reads,5)
  assert.equal(repeat.stop,'读取上限')
})
test('021 取消信号传播，临时失败后已取消则不重试',async () => {
  const controller = new AbortController()
  let notified = false
  let reads = 0
  const result = await weekly('agent',async (_,signal) => {
    reads++
    controller.abort()
    notified = signal?.aborted === true
    throw new Temporary()
  },list,{signal:controller.signal})
  assert.equal(result.stop,'已取消')
  assert.equal(reads,1)
  assert.ok(notified)
  const again = await weekly('agent',localReader(),list,{signal:controller.signal})
  assert.equal(again.calls,0)
  await assert.rejects(weekly('fixed',localReader(),list,{timeoutMs:0}),/总时限/)
})
test('021 模型卡住也受总时限约束，迟到的动作不能读取',async () => {
  let release!:(value:string) => void
  let reads = 0
  const result = await weekly('agent',async () => { reads++; return [] },
    () => new Promise(resolve => { release = resolve }),{timeoutMs:30})
  assert.equal(result.stop,'总时限已到')
  release(await list())
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(reads,0)
})
test('021 真实首轮已返回合法动作，取消后仍无读取；独立运行可交付', () => {
  const record = JSON.parse(readFileSync('lessons/021/observed.json','utf8'))
  assert.equal(JSON.parse(record.first.raw).name,'listTickets')
  assert.equal(record.cancelled.calls,1)
  assert.equal(record.cancelled.stop,'已取消')
  assert.equal(record.tools,0)
  assert.match(record.normal.markdown,/PAY-103.*\n.*D v1/)
})
