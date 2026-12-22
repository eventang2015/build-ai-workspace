import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkCopy, fingerprint, makeMessages, variants } from '../lessons/015/examples.ts'
import { rescore } from '../lessons/015/rescore.ts'
import record from '../lessons/015/observed.json' with { type: 'json' }
import dev from '../lessons/015/dev.json' with { type: 'json' }

test('只改示例，正文一致。无示例不随人物日期改变', () => {
  const [first,second] = dev.examples
  const original = makeMessages('none-v1', first)
  for (const variant of variants) {
    const a = makeMessages(variant, first)
    const b = makeMessages(variant, second)
    assert.deepEqual(a.at(-1), original.at(-1))
    assert.deepEqual(b.at(-1), original.at(-1))
    assert.equal(fingerprint(a) === fingerprint(b), variant === 'none-v1')
    assert.doesNotMatch(JSON.stringify(a), /HOLD-|ARC-/)
  }
})

test('注入三种示例日期，照抄必须无法通过零污染要求', () => {
  const [example] = dev.examples
  for (const date of ['3 月 14 日', '０３/１４', '2026-03-14']) {
    const result = checkCopy('负责人：顾岚，日期：' + date, example)
    assert.throws(() => assert.deepEqual(result.copied, []), assert.AssertionError)
    assert.deepEqual(result.copied, ['示例日期','示例人名'])
  }
  assert.deepEqual(checkCopy('日期：未知', example).copied, [])
  assert.deepEqual(checkCopy('日期：13月14日', example).copied, [])
})
test('客服迁移：新示例的人名与样例编号要独立识别', () => {
  const { copied } = checkCopy('EX-7 由林远跟进', {owner:'林远',date:'9月20日'})
  assert.deepEqual(copied, ['示例人名','示例编号'])
})
test('记录只允许原消息，改日期或抄写会被拦截', () => {
  const changed = structuredClone(record.results)
  changed[1].messages[1].content += '变更'
  assert.throws(() => rescore(changed), /消息已变化/)
  const leak = structuredClone(record.results)
  leak[1].raw += '日期：3月14日'
  assert.throws(() => rescore(leak), /示例事实混入回答/)
})
