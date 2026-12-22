import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { selectModel, check, runner } from '../scripts/local.ts'
import { qwen } from '../src/model.ts'
import { count, factsPrompt, readTickets, review } from '../src/report.ts'

test('型号必须明确，模型准备清单保留发布方指纹', () => {
  assert.match(selectModel().file, /1\.5b/)
  assert.match(selectModel('optional').file, /0\.5b/)
  assert.throws(() => selectModel('typo'), /不自动切换/)
  for (const file of [selectModel(), selectModel('optional'), runner]) {
    assert.match(file.sha256, /^[0-9a-f]{64}$/)
    assert.ok(file.bytes > 0)
  }
})

test('先统计也要重新核对，不能让错误的原答通过', () => {
  const facts = count(readTickets('lessons/006/switch.json'))
  const text = factsPrompt(facts)
  assert.match(text, /完成数：1\n阻塞编号：PAY-201,PAY-203/)
  assert.doesNotMatch(text, /PAY-202/)
  const raw = '完成数：3\n阻塞编号：PAY-201,PAY-203\n说明：需要协调。'
  assert.equal(review(facts, raw).error, '完成数不符')
  assert.ok(review(facts, raw.replace('数：3', '数：1')).delivery)
})
test('缺件、截断和同大小篡改均不能启动', async () => {
  const file = 'lessons/000/pay.json'
  const data = readFileSync(file)
  const spec = { file, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') }
  assert.equal(await check(file, spec), '通过')
  assert.equal(await check('lessons/000/absent-resource', spec), '缺失')
  assert.equal(await check(file, { ...spec, bytes: 1 }), '大小错误')
  assert.equal(await check(file, { ...spec, sha256: '0'.repeat(64) }), '摘要错误')
})
test('超时只尝试一次，错误不携带草稿', async () => {
  let calls = 0
  await assert.rejects(qwen('超时测试', 10, async (_url, options) => {
    calls++
    assert.ok(options?.signal)
    throw new DOMException('timeout', 'TimeoutError')
  }), /请求超时 10 ms/)
  assert.equal(calls, 1)
  const run = spawnSync(process.execPath, ['src/cli.ts', '--timeout-ms', '0'], { encoding: 'utf8' })
  assert.equal(run.status, 1)
  assert.match(run.stdout, /请求次数 0/)
  assert.match(run.stderr, /未交付/)
})
