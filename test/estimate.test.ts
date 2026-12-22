import { test } from 'node:test'
import assert from 'node:assert/strict'
import { diskCheck, idealBytes } from '../lessons/005/estimate.ts'
import models from '../lessons/005/models.json' with { type: 'json' }

test('比较理想权重与发布文件，不能靠理想值决定磁盘是否够用', () => {
  const [main, small] = models
  assert.equal(idealBytes(main.parameters, 4), 770_000_000)
  assert.equal(idealBytes(small.parameters, 4), 245_000_000)
  assert.equal(diskCheck(main.bytes, 800_000_000), '单文件超预算')
  assert.equal(diskCheck(small.bytes, 800_000_000), '单文件可放下，运行待测')
  assert.equal(main.role, 'default')
  assert.equal(small.role, 'optional')
})
test('正好够、零空间、零位宽、半字节取整及客服迁移', () => {
  assert.equal(diskCheck(8, 8), '单文件可放下，运行待测')
  assert.equal(diskCheck(8, 0), '单文件超预算')
  assert.throws(() => idealBytes(2, 0))
  assert.throws(() => diskCheck(2, NaN))
  assert.equal(idealBytes(3, 4), 2)
  assert.equal(idealBytes(490_000_000, 8), 490_000_000)
})
