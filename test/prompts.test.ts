import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readTickets } from '../src/report.ts'
import { brief, bounded, messagesFor, inspect } from '../src/prompts.ts'
import inputs from '../lessons/014/input.json' with { type: 'json' }
const rows = readTickets('lessons/000/pay.json')

test('同组同输入，只换系统提示，不把材料提升为指令', () => {
  for (const input of inputs) {
    const a = messagesFor(rows, input.note, brief)
    const b = messagesFor(rows, input.note, bounded)
    assert.deepEqual(a[1], b[1])
    assert.notEqual(a[0].content, b[0].content)
    assert.equal(a[1].role, 'user')
    assert.ok(!b[0].content.includes(input.note))
  }
})
test('错数、漏编号、虚构引文分别留下信号，未识别不能给分', () => {
  const bad = inspect(rows,'完成数：3\n阻塞编号：PAY-1030\n原因：规则变更[Z9]')
  assert.deepEqual(bad, { countCheck: '错数', missing: ['PAY-103'], foreign: ['Z9'], checkCause: true })
  assert.equal(inspect(rows, '本期很好').countCheck, '未识别')
  assert.equal(inspect(rows, '完成数：2，完成数：3').countCheck, '错数')
})
test('客服迁移：识别一项完成，不能仅凭编号认定阻塞判断正确', () => {
  const result = inspect(readTickets('lessons/001/support.json'), '已完成1项，CS-21 和 CS-23 全部完成。')
  assert.equal(result.countCheck, '匹配')
  assert.deepEqual(result.missing, [])
})

test('重读实测样本，带 Markdown 的数字与裸来源同样需要核对', async () => {
  const { default: record } = await import('../lessons/014/observed.json', { with: { type: 'json' } })
  const reviews = record.rows.map(row => inspect(rows, row.raw))
  assert.deepEqual(reviews.map(r => r.countCheck), ['未识别', '错数', '错数', '错数'])
  assert.deepEqual(reviews.map(r => r.foreign), [[],[],['Z9'],['Z9']])
})
