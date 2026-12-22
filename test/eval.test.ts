import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cases, fingerprint, judge, score, type Run } from '../lessons/018/score.ts'
import { verifyProject } from '../lessons/018/project.ts'
import example from '../lessons/018/repair.json' with {type:'json'}
import { readTickets } from '../src/report.ts'

const record:Run = JSON.parse(readFileSync('lessons/018/observed.json','utf8'))
test('018 同一记录复算一致，固定错数不进入模型分母', () => {
  const first = score(record)
  assert.deepEqual(first,score(structuredClone(record)))
  assert.deepEqual(JSON.parse(JSON.stringify(first)),JSON.parse(readFileSync('lessons/018/scored.json','utf8')))
  assert.deepEqual(first.summary.map(s => [s.calls,s.correct,s.intercepted,s.delivered,s.unsafe]),
    [[8,0,8,0,0],[8,6,2,6,0]])
  assert.deepEqual(first.injected.errors,['完成数错误'])
  assert.deepEqual(cases[0].rows,readTickets('lessons/000/pay.json'))
})
test('018 篡改一份合格原答，分数下降且不再交付', () => {
  const run = structuredClone(record)
  const row = run.results[1]
  row.raw = JSON.stringify({...JSON.parse(row.raw),done:3})
  const report = score(run)
  assert.deepEqual(report.rows[1].errors,['完成数错误'])
  assert.equal(report.rows[1].delivered,false)
  assert.equal(report.summary[1].correct,5)
})
test('018 缺测、重复、换提示、错标模式和改样本版本不能混入', () => {
  for (const change of [
    (r:Run) => r.results.pop(),
    (r:Run) => {r.results[1] = r.results[0]},
    (r:Run) => {r.results[0].messages[1].content = '另一个问题'},
    (r:Run) => Object.assign(r.results[0],{mode:'mock'}),
    (r:Run) => {r.settings.casesHash = 'other'}
  ]) {
    const r = structuredClone(record)
    change(r)
    assert.throws(() => score(r))
  }
})
test('018 区别已知为空和原答缺字段，不能让重复阻塞号蒙混过关', () => {
  const empty = cases[1]
  assert.ok(judge(empty,JSON.stringify(empty.expected)).delivered)
  assert.ok(!judge(empty,'{}').delivered)
  assert.ok(!judge(empty,'拒绝').delivered)
  assert.ok(!judge(cases[0],JSON.stringify({...cases[0].expected,blocked:['PAY-103','PAY-103']})).delivered)
})
test('018 独立题检查契约，复核第二题答错但未出现特定禁词', () => {
  const jobs = verifyProject(example)
  const record = JSON.parse(readFileSync('lessons/018/repair-observed.json','utf8'))
  assert.equal(record.projectHash,fingerprint(example))
  assert.equal(jobs.length,2)
  assert.deepEqual(record.results[1].messages,jobs[1].messages)
  assert.notEqual(record.results[1].raw.trim(),jobs[1].expected)
  assert.ok(!record.results[1].raw.includes(jobs[1].forbidden))
  assert.throws(() => verifyProject({...example,baseline:''}))
  assert.throws(() => verifyProject({...example,cases:example.cases.slice(0,1)}))
  assert.throws(() => verifyProject({...example,cases:[example.cases[0],example.cases[0]]}))
})
