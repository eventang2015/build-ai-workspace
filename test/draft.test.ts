import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readTickets } from '../src/report.ts'
import { makeDraft, checkDraft } from '../src/draft.ts'

const rows = readTickets('lessons/000/pay.json')
const valid = readFileSync('lessons/016/valid.json','utf8')
const { items } = JSON.parse(valid)
const bad = JSON.stringify({done:3,items})
test('016 合法私稿含合计、阻塞和来源，顺序可以改变', () => {
  const result = checkDraft(rows, JSON.stringify({ done:2, items: items.toReversed() }))
  assert.ok('markdown' in result)
  assert.match(result.markdown, /完成数：2\n阻塞编号：PAY-103\n\n- PAY-103 · 阻塞 \[T3\]/)
})
test('016 缺字段、额外属性、类型错与业务错分开', () => {
  for (const sample of [{items},{done:'2', items},{done:2,items,owner:'X'},{done:2,items:[null]}]) {
    assert.deepEqual(checkDraft(rows, JSON.stringify(sample)),{format:false,error:'字段或类型错误'})
  }
  assert.deepEqual(checkDraft(rows,bad),{format:true,error:'完成数不符'})
  for (const [payload,error] of [
    [valid.replace('T2','T1'),'来源错配或重复'],
    [valid.replace('阻塞','已完成'),'状态不符'],
    [JSON.stringify({done:2,items:items.slice(0,2)}),'工单遗漏']
  ]) assert.deepEqual(checkDraft(rows,payload),{format:true,error})
})
test('016 只纠错一次，失败不渲染，传输错误不伪装成回答', async () => {
  const failed = await makeDraft(rows, async () => bad)
  assert.equal(failed.attempts.length,2)
  assert.equal(failed.markdown,undefined)
  const ok = await makeDraft(rows, async messages => messages[1].content.includes('完成数不符') ? valid : bad)
  assert.equal(ok.attempts[0].raw,bad)
  assert.ok(ok.markdown)
  await assert.rejects(makeDraft(rows,async () => { throw Error('断开') }),/断开/)
})
test('016 复核两组实测原答，格式合规仍可能漏单', () => {
  const record = JSON.parse(readFileSync('lessons/016/observed.json','utf8'))
  assert.deepEqual(record.rows,rows)
  for (const run of record.results) {
    for (const attempt of run.attempts) {
      assert.deepEqual(checkDraft(rows,attempt.raw),{format:attempt.format,error:attempt.error})
    }
  }
  assert.equal(record.results[1].attempts[1].error,'工单遗漏')
})
test('016 客服来源对调，即使状态相同也拦截', () => {
  const support = readTickets('lessons/001/support.json')
  const items = support.map((row,i) => ({...row,source:'T' + (3-i)}))
  assert.deepEqual(checkDraft(support,JSON.stringify({done:1,items})),{format:true,error:'来源错配或重复'})
})
