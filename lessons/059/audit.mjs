import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const { paths } = JSON.parse(readFileSync('.local/loop.json', 'utf8'))
assert.equal(paths.length, 6)
assert.equal(new Set(paths.map(p => p.task)).size, 6, '需要六个不同的任务')

// 用独立预期核对两条路径，不能只问它们是否相等。
const expected = [
  ['MIN', ['MIN'], 'attach', 'resubmitted'],
  ['REQ-MIN', ['REQ','MIN'], 'attach', 'resubmitted'],
  ['REQ-KEEP-MIN', ['REQ','KEEP'], 'handoff', 'returned']
]
function check(path, ids, last, stage) {
  assert.deepEqual(path.attempts.map(a => a.id), ids, '候选读取顺序或次数不符')
  const trace = ['generate', 'verify']
  for (const _ of ids) trace.push('search','verify')
  assert.deepEqual(path.trace, [...trace, last], '执行轨迹不符')
  assert.equal(path.stage, stage, '业务状态不符')
  if (last === 'attach') {
    assert.equal(path.proof.id, 'MIN')
    assert.ok(path.proof.locator)
  } else assert.equal(path.proof, null)
}
for (const [name, ids, last, stage] of expected) {
  for (const runner of ['hand','graph']) {
    const path = paths.find(p => p.key === runner+'-'+name)
    assert.ok(path, '缺少轨迹 '+runner+'-'+name)
    check(path, ids, last, stage)
    console.log(path.key, ids.join(' → '), last, stage)
    if (last === 'handoff') {
      // 只在内存中的副本追加一条伪造记录，不访问第三份材料。
      const bad = structuredClone(path)
      bad.attempts.push({ id:'MIN' })
      assert.throws(() => check(bad, ids, last, stage), /读取顺序或次数/)
    }
  }
}
console.log('AUDIT PASS 6 两条越界记录均被识别')
