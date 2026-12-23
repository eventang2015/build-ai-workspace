import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// 只核对观察表，不连接工作台，也不判断某人是否真的到场。
export function assess(data: unknown) {
  assert.ok(Array.isArray(data) && data.length <= 10, '每批预先固定十人，缺席不得补造记录')
  const seen = new Set<string>()
  let independent = 0
  let critical = 0
  const friction = []
  for (const row of data) {
    assert.ok(row?.mode === '首次真人', '自动脚本、复测和模拟另表记录')
    assert.match(row.id, /^P(0[1-9]|10)$/, '只用 P01 至 P10')
    assert.ok(!seen.has(row.id), '同一首次试用不能重复计算')
    seen.add(row.id)
    for (const key of ['completed','accurate','misdirected','unauthorized']) {
      assert.equal(typeof row[key], 'boolean', '请核实 ' + key)
    }
    for (const key of ['evidence','firstHelp','problem']) {
      assert.ok(typeof row[key] === 'string' && row[key].trim(), '缺少观察项 ' + key)
    }
    const incident = row.misdirected || row.unauthorized || !row.accurate
    if (incident) critical++
    if (row.completed && !incident && row.firstHelp.trim() === '无') independent++
    else {
      assert.notEqual(row.problem.trim(), '无', '请写下未独立通过的原因')
      friction.push({ id:row.id, help:row.firstHelp, problem:row.problem })
    }
  }
  const verdict = critical > 0 ? '关键错误，停止并核查'
    : data.length < 10 ? '待验'
    : independent >= 8 ? '达到本批目标' : '未达到本批目标'
  return { participants:data.length, independent, critical, friction, verdict }
}
if (import.meta.main) {
  const path = process.argv[2]
  const rows = path ? JSON.parse(readFileSync(path, 'utf8')) : []
  console.log('按观察表统计，真人身份和证据仍需人工复核', assess(rows))
}
