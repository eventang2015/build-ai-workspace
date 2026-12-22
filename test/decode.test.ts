import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initial, choose, decode } from '../lessons/011/decode.ts'

const greedy = { temperature: 0, k: 4, p: 1 }
const sample = { temperature: 1, k: 3, p: 0.8 }

test('贪心不需要随机数，结束标记不拼入正文', () => {
  const result = decode(greedy, [], 4)
  assert.equal(result.text, '阻塞。')
  assert.equal(result.stop, '结束标记')
  assert.equal(result.steps.length, 3)
  assert.equal(decode(greedy, [], 1).stop, '预算耗尽')
  assert.equal(decode(greedy, [], 0).steps.length, 0)
})
test('先截 k 再做累计截断，重新归一化后抽取并改变下一行', () => {
  const result = decode(sample, [0.7,0.2], 3)
  assert.equal(result.text, '待核')
  assert.equal(result.steps[1].prefix, '待核')
  assert.equal(result.steps[1].selected, '<结束>')
  const candidates = result.steps[0].candidates
  assert.equal(candidates.length, 2)
  assert.ok(Math.abs(candidates[0].probability - 5/8) < 1e-9)
  assert.ok(Math.abs(candidates[1].probability - 3/8) < 1e-9)
  assert.notDeepEqual(result.steps[1].scores, decode(greedy, [], 2).steps[1].scores)
})
test('非法参数拒绝，低温与客服预算只改变单个因素', () => {
  assert.throws(() => choose(initial, { ...sample, p: 0 }, 0), /策略/)
  assert.throws(() => choose(initial, { ...sample, k: 0 }, 0), /策略/)
  assert.throws(() => decode(sample, [], 1), /随机数/)
  assert.equal(choose(initial, { ...sample, temperature: 0.5 }, 0.7).selected, '阻塞')
  const short = decode(sample, [0.7], 1)
  assert.equal(short.text, '待核')
  assert.equal(short.stop, '预算耗尽')
})
