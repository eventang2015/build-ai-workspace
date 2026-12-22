import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { summarize, type Row } from '../lessons/025/score.ts'

const rows:Row[] = JSON.parse(readFileSync('lessons/025/observed.json','utf8')).rows
test('025 正式与注入不混计，原记录可重复复算',() => {
  const report = summarize(rows)
  assert.deepEqual(report,summarize(structuredClone(rows)))
  assert.deepEqual(report.map(r => [r.n,r.reads,r.requests]),[
    [1,2,4],[1,2,4],[4,6,14],[4,6,14],[8,12,28],[8,12,28]
  ])
  assert.deepEqual(report.slice(2).map(r => r.meanMs),[6021.911,5949.464,12.352,20.19])
})
test('025 去掉慢样本、改数和交换顺序都应失败',() => {
  assert.throws(() => summarize(rows.slice(2)))
  const change = structuredClone(rows)
  change[2].markdown = change[2].markdown?.replace('完成数：2','完成数：3')
  assert.throws(() => summarize(change),/人工答案/)
  const exchanged = structuredClone(rows)
  exchanged.splice(2,2,rows[3],rows[2])
  assert.throws(() => summarize(exchanged))
})
