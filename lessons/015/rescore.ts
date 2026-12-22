import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import dev from './dev.json' with { type: 'json' }
import { checkCopy, fingerprint, makeMessages, variants } from './examples.ts'

export function rescore(data: unknown) {
  if (!Array.isArray(data) || data.length !== 5) throw Error('需要五条原答')
  let i = 0
  for (const variant of variants) {
    for (const example of variant === 'none-v1' ? dev.examples.slice(0,1) : dev.examples) {
      const row: unknown = data[i++]
      if (!row || typeof row !== 'object' || !('messages' in row) || !Array.isArray(row.messages) ||
          !('variant' in row) || !('hash' in row) || !('raw' in row) || typeof row.raw !== 'string') {
        throw Error('记录字段不完整')
      }
      assert.equal(row.variant, variant)
      assert.equal(row.hash, fingerprint(row.messages), '记录中的消息已变化')
      assert.equal(row.hash, fingerprint(makeMessages(variant, example)), '当前提示与记录不匹配')
      const { copied } = checkCopy(row.raw, example)
      assert.deepEqual(copied, [], '示例事实混入回答')
    }
  }
}

if (import.meta.main) {
  const record = JSON.parse(readFileSync(process.argv[2] ?? 'lessons/015/observed.json','utf8'))
  rescore(record.results)
  console.log('五份提示一致，未发现已标记的示例污染。业务字段仍需核对。')
}
