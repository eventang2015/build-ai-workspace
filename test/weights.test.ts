import { test } from 'node:test'
import assert from 'node:assert/strict'
import { softmax, mix } from '../lessons/009/weights.ts'

const scores = [0,Math.log(2),Math.log(3)]
const values = [[1,0], [0,3], [1,2]]
function close(row: number[], expected: number[]) {
  assert.equal(row.length, expected.length)
  row.forEach((x, i) => assert.ok(Math.abs(x - expected[i]) < 1e-9))
}

test('手算对照，整体平移 1000 后仍可归一化', () => {
  for (const shift of [0, 1000, -1000]) {
    const row = softmax(scores.map(n => n + shift))
    close(row.exp, [1/3,2/3,1])
    close(row.weights, [1/6,2/6,3/6])
    assert.ok(row.weights.every(w => w >= 0))
    close([row.weights.reduce((a,b) => a+b, 0)], [1])
    close(mix(row.weights, values), [2/3,2])
  }
})
test('屏蔽最大项要重新取最大值和分母', () => {
  const row = softmax([0, Math.log(2), 10000], [true,true,false])
  assert.equal(row.max, Math.log(2))
  assert.equal(row.weights[2], 0)
  close(row.weights, [1/3,2/3,0])
  close(mix(row.weights, values), [1/3,2])
  assert.throws(() => softmax(scores, [false,false,false]), /没有可用位置/)
  assert.throws(() => softmax(scores, [true]), /长度/)
  assert.throws(() => mix([1,0,0], [[1],[1,2],[1]]), /等维/)
  assert.throws(() => mix([1/6,2/6,0], values), /归一化/)
})
test('迁移：客服材料屏蔽第二条', () => {
  const row = softmax(scores, [true,false,true])
  close(row.weights, [1/4,0,3/4])
  close(mix(row.weights, values), [1,1.5])
})
