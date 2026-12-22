import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lookup, cosine, dot } from '../lessons/008/vectors.ts'

test('查三行，编号相邻不能推出向量相似', () => {
  const [a,b,c] = [0,1,2].map(lookup)
  assert.deepEqual([a,b,c], [[1,0],[0,1],[2,0]])
  assert.equal(dot(a,b), 0)
  assert.equal(cosine(a,b), 0)
  assert.equal(dot(a,c), 2)
  assert.equal(cosine(a,c), 1)
  c[0] = 4
  assert.equal(dot(a,c), 4)
  assert.equal(cosine(a,c), 1)
  assert.equal(cosine(a,[-2,0]), -1)
  assert.deepEqual(lookup(2), [2,0])
})
test('拒绝越界、不同维度、无穷和零向量', () => {
  assert.throws(() => lookup(59897), /词表/)
  assert.throws(() => dot([1],[1,2]), /等长/)
  assert.throws(() => dot([Infinity],[1]), /有限/)
  assert.throws(() => cosine([0,0],[1,0]), /零向量/)
})
test('迁移：客服向量排序因比较方法不同而翻转', () => {
  const q = [1,0], a = [3,4], b = [2,0]
  assert.equal(dot(q,a), 3)
  assert.equal(cosine(q,a), 0.6)
  assert.ok(dot(q,a) > dot(q,b))
  assert.ok(cosine(q,a) < cosine(q,b))
})
