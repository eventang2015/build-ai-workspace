import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { samples, sizes } from '../lessons/007/tokens.ts'

test('码点长度与 UTF-8 字节数分开，保留前导空格', () => {
  assert.deepEqual(sizes('阻塞'), { codePoints: 2, bytes: 6 })
  assert.deepEqual(sizes('🧭'), { codePoints: 1, bytes: 4 })
  assert.equal(samples[2], ' ' + samples[1])
})

test('复核 007 保存的编号与服务用量，不调用推理服务', () => {
  const record = JSON.parse(readFileSync('lessons/007/observed.json', 'utf8'))
  assert.deepEqual(record.rows.map((r: { raw: number[] }) => r.raw.length), [2,5,5,14,119,5])
  assert.deepEqual(record.rows[1].raw, [59897,12,16,15,18])
  assert.deepEqual(record.rows[2].raw, [49377,12,16,15,18])
  for (const row of record.rows) {
    assert.equal(row.chat.length, row.promptTokens)
    assert.notEqual(row.plainCount, row.promptTokens)
    assert.equal(row.extra, row.chat.length - row.raw.length)
    assert.equal(row.completionTokens, 1)
    assert.deepEqual(sizes(row.content), { codePoints: row.codePoints, bytes: row.bytes })
  }
  assert.equal(record.rows[4].promptTokens, 148)
})
