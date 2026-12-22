import { test } from 'node:test'
import assert from 'node:assert/strict'
import { layer } from '../lessons/010/layer.ts'

test('第二行的分数、权重和输出对照手算', () => {
  const row = layer([0,1,2])[1]
  assert.deepEqual(row.x, [0,1.5])
  assert.deepEqual(row.mask, [true,true,false])
  const expected = 1 / (1 + Math.exp(2.25 / Math.sqrt(2)))
  assert.ok(Math.abs(row.weights[0] - expected) < 1e-9)
  assert.equal(row.weights[2], 0)
  assert.equal(row.hidden.length, 3)
  assert.ok(Math.abs(row.output[0] - 2.25 * (1 - expected)) < 1e-9)
  assert.ok(Math.abs(row.output[1] - 1.5 * (1.5 + expected)) < 1e-9)
  assert.equal(row.probabilities.length, 4)
  assert.ok(Math.abs(row.probabilities.reduce((a,b) => a+b,0) - 1) < 1e-9)
})
test('未来变化不改变前缀输出，移除掩码能复现错误', () => {
  for (const causal of [true,false]) {
    const a = layer([0,1,2], causal)
    const b = layer([0,1,0], causal)
    const prefix = (rows: typeof a) => rows.slice(0,2).map(r => r.probabilities)
    if (causal) assert.deepEqual(prefix(a), prefix(b))
    else assert.notDeepEqual(prefix(a), prefix(b))
    assert.notDeepEqual(a[2].output, b[2].output)
  }
})
test('迁移：客服记录第二项更正，第一项不变，第二项可变', () => {
  const a = layer([0,1,2])
  const b = layer([0,2,2])
  assert.deepEqual(a[0].output, b[0].output)
  assert.notDeepEqual(a[1].output, b[1].output)
})
