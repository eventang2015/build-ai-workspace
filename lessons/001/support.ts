import assert from 'node:assert/strict'
import { count, readTickets, review } from '../../src/report.ts'
import { mock } from '../../src/model.ts'

const facts = count(readTickets(new URL('./support.json', import.meta.url)))
const draft = '完成数：1\n阻塞编号：CS-23，CS-21\n说明：有两件客服事项待协调。'
const result = review(facts, draft)
assert.ok(result.delivery)
assert.equal(review(facts, draft.replace('CS-21', 'CS-23')).error, '阻塞编号不符')
assert.ok(review(facts, mock.ok).error)
console.log(result.delivery, '重复编号与过期回答均已拦截。')
