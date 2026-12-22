import { test } from 'node:test'
import assert from 'node:assert/strict'
import { classify, experiment, history, split } from '../lessons/003/risk.ts'

test('手算的七个候选、阈值边界和两类验证错误', () => {
  const result = experiment(history)
  assert.deepEqual(result.trials.map(t => t.errors), [3,2,1,0,1,2,3])
  assert.equal(result.threshold, 3)
  assert.equal(classify(3, result.threshold), true)
  assert.deepEqual(result.validation.fp, ['H-9'])
  assert.deepEqual(result.validation.fn, ['H-8'])
  assert.deepEqual(result.baseline.fn, ['H-8','H-10'])
  assert.equal(result.baseline.errors, result.validation.errors)
})
test('删除完成日不改变结果，反转全部验证标签不改变训练或预测', () => {
  const base = experiment(history)
  assert.deepEqual(experiment(history.map(({ finished, ...r }) => r)), base)
  const next = experiment(history.map(r => r.observed < split ? r : { ...r, late: !r.late }))
  assert.deepEqual(next.trials, base.trials)
  assert.equal(next.threshold, base.threshold)
  assert.deepEqual(next.validation.predictions.map(r => r.predicted),
    base.validation.predictions.map(r => r.predicted))
})
test('拒绝标签未成熟、重复样本与空验证集', () => {
  assert.throws(() => experiment([{ ...history[0], observed: '2026-11-08' }, ...history.slice(1)]), /尚未成熟/)
  assert.throws(() => experiment([...history, history[0]]), /重复/)
  assert.throws(() => experiment(history.slice(0, 6)), /非空/)
})
test('迁移到客服，误报成本 1、漏报成本 4', () => {
  const { validation, baseline } = experiment(history)
  const cost = (s: typeof validation) => s.fp.length + 4 * s.fn.length
  assert.equal(cost(validation), 5)
  assert.equal(cost(baseline), 8)
})
