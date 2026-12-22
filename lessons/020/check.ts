import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { count, readTickets } from '../../src/report.ts'
import { draftFrom } from '../../src/loop.ts'
import { ticketStore } from '../../src/tools.ts'

export function check(file:string) {
  const {results} = JSON.parse(readFileSync(file,'utf8'))
  assert.equal(results.length,4)
  for (const [i,row] of results.entries()) {
    assert.equal(row.mode,i%2 ? 'agent' : 'fixed')
    assert.equal(row.file,i<2 ? 'lessons/000/pay.json' : 'lessons/020/clear.json')
    const rows = readTickets(row.file)
    const store = ticketStore(rows)
    const details = count(rows).blocked.map(id => store.getTicket(id)!)
    const steps = row.trace.slice(0,-1)
    assert.deepEqual(steps.map((s:{raw:string}) => JSON.parse(s.raw).name),
      ['listTickets', ...details.map(() => 'getTicket'),'finish'])
    assert.deepEqual(steps[0].result.data,rows)
    details.forEach((d,j) => assert.deepEqual(steps[j+1].result.data,d))
    assert.equal(row.stop,'完成')
    const expected = draftFrom({rows,details},row.trace.at(-1).answer)
    assert.ok(expected)
    assert.equal(row.markdown,expected)
    assert.equal(row.calls,row.mode === 'agent' ? steps.length + 1 : 1)
  }
}

if (import.meta.main) {
  check(process.argv[2] ?? 'lessons/020/observed.json')
  console.log('四条轨迹、调用次数、事实与私稿一致')
}
