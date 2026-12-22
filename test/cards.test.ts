import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tasks, sample, checkSentence } from '../lessons/002/cards.ts'

const { rows, id, now, due } = sample

test('三张任务卡分开判断，阻塞但未到期', () => {
  const { rule, risk, summary } = tasks(rows, id, now, due)
  assert.equal(rule.output, true)
  assert.equal(risk.output, '待预测，结果未知')
  assert.equal(summary.output, 'PAY-103 当前状态为阻塞。')
  assert.ok(checkSentence(summary.output, 'PAY-103 当前状态为阻塞。'))
  assert.ok(!checkSentence(summary.output, summary.wrong))
  assert.ok(!checkSentence(summary.output, 'PAY-103 一定会延期。'))
})
test('观察时刻恰好到期、提前完成、缺单', () => {
  assert.equal(tasks(rows, id, due, due).risk.output, '已到期未完成')
  assert.equal(tasks(rows, 'PAY-101', now, due).rule.output, false)
  assert.throws(() => tasks(rows, 'PAY-404', now, due), /缺少目标/)
  assert.throws(() => tasks(rows, id, 'bad', due), /日期/)
})
test('迁移到客服，改截止时刻只改变到期判断', () => {
  const tickets = [{ id: 'CS-7', status: '阻塞' }] as const
  const early = tasks([...tickets], 'CS-7', now, due)
  const late = tasks([...tickets], 'CS-7', now, now)
  assert.deepEqual(early.rule, late.rule)
  assert.deepEqual(early.summary, late.summary)
  assert.notEqual(early.risk.output, late.risk.output)
})
