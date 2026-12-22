import assert from 'node:assert/strict'
import { test } from 'node:test'
import data from '../lessons/012/cases.json' with { type: 'json' }
import { decide, evaluate, question } from '../src/evidence.ts'

const [delay, event, signed, conflict] = data.records
for (const item of data.cases) {
  test('独立人工标签与结论一致：' + item.name, () => {
    const sources = data.records.filter(r => item.ids.includes(r.id))
    assert.equal(decide(sources).conclusion, item.expected)
    assert.ok(evaluate(sources, item.expected).accepted)
    for (const source of data.records) {
      assert.equal(question(sources).includes(source.text), item.ids.includes(source.id))
    }
  })
}
test('拒绝把同日变化说成原因，保留待补证据', () => {
  for (const raw of ['规则变更', '同日的规则变更导致延期。', '原因未知，但肯定是规则变更。']) {
    const result = evaluate([delay,event], raw)
    assert.equal(result.accepted, false)
    assert.equal(result.raw, raw)
    assert.match(result.delivery, /原因未知.*补交/)
    assert.doesNotMatch(result.delivery, /规则变更/)
  }
})
test('互斥签字记录不取最后一份，撤掉一份后按余下证据重算', () => {
  const result = evaluate([delay,event,conflict,signed], '规则变更')
  assert.equal(result.accepted, false)
  assert.match(result.delivery, /记录冲突.*撤销记录/)
  assert.equal(decide([delay,conflict]).conclusion, '设备故障')
  assert.throws(() => decide([signed]), /缺少延期/)
  assert.throws(() => decide([delay,{ id:'U', kind:'signed', text:'无理由' }]), /缺少原因/)
})
test('客服迁移，缺失与冲突分别保留', () => {
  const late = { id:'C', kind:'delay', text:'回访已延期' }
  const first = { id:'F', kind:'signed', text:'签字确认排班遗漏', cause:'排班遗漏' }
  const other = { id:'G', kind:'signed', text:'签字否认遗漏，仅因线路中断', cause:'线路中断' }
  assert.equal(decide([late]).conclusion, '原因未知')
  assert.equal(decide([late,first,other]).conclusion, '记录冲突')
})
