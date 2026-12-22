import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { count, prompt, readTickets, review } from '../src/report.ts'
import { endpoint, mock, qwen } from '../src/model.ts'

const rows = readTickets('lessons/000/pay.json')
const facts = count(rows)
function cli(...args: string[]) {
  const run = spawnSync(process.execPath, ['src/cli.ts', ...args], { encoding: 'utf8' })
  if (run.error) throw run.error
  return run
}

test('从入口读取三单并交付，显式模拟不调用服务', () => {
  assert.deepEqual(facts, { done: 2, blocked: ['PAY-103'] })
  const run = cli('--model', 'mock')
  assert.equal(run.status, 0)
  assert.match(run.stdout, /程序交付 本批完成 2 项，阻塞编号为PAY-103/)
  assert.match(run.stdout, /本机请求次数 0/)
})
for (const [sample, error] of [['wrong', '完成数不符'], ['missing', '阻塞编号不符']]) {
  test('拒绝 ' + sample, () => {
    const run = cli('--model', 'mock', '--sample', sample)
    assert.equal(run.status, 2)
    assert.ok(run.stderr.includes(error))
    assert.match(run.stdout, /原答/)
    assert.doesNotMatch(run.stdout, /程序交付/)
  })
}
test('完成数没变，阻塞单换人，旧答案仍失败', () => {
  const run = cli('--model', 'mock', '--file', 'lessons/001/changed.json')
  assert.equal(run.status, 2)
  assert.match(run.stderr, /阻塞编号不符/)
  assert.match(run.stdout, /"blocked":\["PAY-101"\]/)
})
test('客服交接按集合核对，不漏单，不重复，不要求固定顺序', () => {
  const other = count(readTickets('lessons/001/support.json'))
  assert.deepEqual(other, { done: 1, blocked: ['CS-21', 'CS-23'] })
  const answer = '完成数：1\n阻塞编号：CS-23，CS-21\n说明：请跟进。'
  assert.ok(review(other, answer).delivery)
  assert.ok(review(other, answer.replace('CS-21', 'CS-23')).error)
  assert.ok(review(other, mock.ok).error)
})
test('没有阻塞与漏填字段分开；说明即使自相矛盾也不进入交付', () => {
  const clean = { done: 2, blocked: [] }
  assert.ok(review(clean, mock.missing).delivery)
  assert.ok(review(clean, mock.missing.replace('无', '')).error)
  assert.ok(review(facts, mock.ok + '\n附注').error)
  const result = review(facts, mock.ok.replace('还有工单需要协调', '全部完成'))
  assert.equal(result.delivery, '本批完成 2 项，阻塞编号为PAY-103。')
})
test('验证 HTTP 请求形状和正文提取（注入固定响应）', async () => {
  const input = prompt(rows)
  const raw = await qwen(input, 1000, async (url, options) => {
    assert.equal(url, endpoint)
    assert.equal(options?.method, 'POST')
    assert.equal(options?.redirect, 'error')
    assert.deepEqual(JSON.parse(String(options?.body)).messages, [{ role: 'user', content: input }])
    return Response.json({ choices: [{ message: { content: mock.ok } }] })
  })
  assert.equal(raw, mock.ok)
})
test('服务不可用、返回异常时中止', async () => {
  await assert.rejects(qwen('', 1000, async () => { throw Error('ECONNREFUSED') }), /本机 Qwen.*ECONNREFUSED/)
  await assert.rejects(qwen('', 1000, async () => new Response(null, { status: 503 })), /HTTP 503/)
  await assert.rejects(qwen('', 1000, async () => Response.json({})), /响应缺少正文/)
  const run = cli('--sample', 'wrong')
  assert.equal(run.status, 1)
  assert.match(run.stderr, /样例仅限 mock/)
})
