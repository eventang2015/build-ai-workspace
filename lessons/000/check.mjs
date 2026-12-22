import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const start = performance.now()
const source = new URL('./pay.json', import.meta.url)
const tickets = JSON.parse(readFileSync(source, 'utf8'))

// 本题每个编号只有一行，状态只有两种。输入变了先复核口径。
assert.equal(new Set(tickets.map(t => t.id)).size, tickets.length, '编号重复')
assert.ok(tickets.every(t => ['已完成', '阻塞'].includes(t.status)), '未知状态')
const done = tickets.filter(t => t.status === '已完成').map(t => t.id)
const blocked = tickets.filter(t => t.status === '阻塞').map(t => t.id)

// 人先逐行标出答案，避免用同一段计算给自己打分。
assert.deepEqual(done, ['PAY-101', 'PAY-102'])
assert.deepEqual(blocked, ['PAY-103'])
function checkCount(answer) {
  assert.equal(answer, done.length, '完成数不符')
}
checkCount(2)
console.log('正例通过 | 完成', done.length, '| 阻塞', blocked.join(', '))

// 只有预期的断言错误才算通过。换成 2，整个自测应当失败。
assert.throws(() => checkCount(3), {
  name: 'AssertionError', message: /^完成数不符/, code: 'ERR_ASSERTION', operator: 'strictEqual', actual: 3, expected: 2
})
console.log('反例通过 | 已拦截“完成 3 项”')
console.log('自测耗时', (performance.now() - start).toFixed(2), 'ms')
