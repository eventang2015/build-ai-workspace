import { test } from 'node:test'
import assert from 'node:assert/strict'
import { curve, loss, predict, slope, train } from '../lessons/004/hours.ts'

function close(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} 与 ${expected} 不一致`)
}

test('从手算复现一次更新和步长过大的反例', () => {
  close(loss(1, train), 2.5)
  close(loss(0.99, train), 2.55025)
  close(loss(1.01, train), 2.45025)
  close(slope(1), -5)
  close(curve(0.1)[1].weight, 1.5)
  close(curve(0.1)[1].training, 0.625)
  close(curve(0.5)[1].training, 5.625)
  assert.throws(() => curve(0), /学习率/)
})
test('训练误差持续下降，验证误差从第一轮后上升', () => {
  const points = curve(0.1)
  close(points[1].validation, 0)
  for (let i = 2; i < points.length; i++) {
    assert.ok(points[i].training < points[i-1].training)
    assert.ok(points[i].validation > points[i-1].validation)
  }
})
test('推理只换输入，迁移步长 0.2 可一步到达训练最小值', () => {
  const point = curve(0.1)[1]
  const snapshot = { ...point }
  close(predict(point.weight, 4), 6)
  close(predict(point.weight, 6), 9)
  assert.deepEqual(point, snapshot)
  close(curve(0.2)[1].weight, 2)
  close(curve(0.2)[1].training, 0)
  close(curve(0.2)[1].validation, 2.25)
})
