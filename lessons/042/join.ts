import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { count, readTickets } from '../../src/report.ts'
import { delay, instant, loadDictionary } from '../../src/terms.ts'

const rows = readTickets('lessons/000/pay.json')
const db = new DatabaseSync(':memory:')
try {
  loadDictionary(db)
  db.exec('CREATE TABLE batch(project TEXT, ticket TEXT, status TEXT)')
  const add = db.prepare('INSERT INTO batch VALUES(?,?,?)')
  for (const row of rows) add.run('PAY', row.id, row.status)
  // 故意只拿项目号做连接，时间线的每条记录都会复制整批状态。
  const bad = db.prepare(`SELECT count(*) AS pairs, sum(b.status='已完成') AS inflated
    FROM batch b JOIN timeline t ON b.project=t.project`).get()
  const sameId = db.prepare(`SELECT count(*) AS n FROM batch b JOIN timeline t
    ON b.project=t.project AND b.ticket=t.task`).get()
  const facts = count(rows)
  assert.equal(bad?.pairs, 9)
  assert.equal(bad?.inflated, 6)
  assert.equal(sameId?.n, 0)
  assert.equal(facts.done, 2)
  console.log({ completed: facts.done, ...bad, matchingKeys: sameId?.n })
  const times = ['2026-12-17T18:00:00+08:00', '2026-12-22T09:00:00+08:00']
  const reports = times.map(t => delay(db, 'PAY', 'T17', instant(t)))
  assert.deepEqual(reports.map(r => r.rule?.version), [1,2])
  assert.deepEqual(reports.map(r => r.discussion?.length), [1,2])
  for (const r of reports) {
    assert.equal(r.record?.id, 'T17-E1')
    assert.match(r.report, /延期原因未核实/)
    console.log(r.report)
  }
  assert.equal(delay(db, 'PAY', 'PAY-103', instant(times[1])).status, '未核实')
  console.log('JOIN PASS')
} finally { db.close() }
