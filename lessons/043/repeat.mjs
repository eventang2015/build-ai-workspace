import assert from 'node:assert/strict'
import { countWeek, week } from '../../src/weekly.ts'
import rows from './events.json' with {type:'json'}

const first = rows[0]
const repeated = {...first,row:17,known:'2026-12-14T09:30:00+08:00'}
const opened = {...first,row:18,event:'E18',state:'重开',
  at:'2026-12-20T09:00:00+08:00',known:'2026-12-20T09:02:00+08:00'}
const closed = {...first,row:19,event:'E19',
  at:'2026-12-20T10:00:00+08:00',known:'2026-12-20T10:02:00+08:00'}
const before = countWeek(rows,week)
const after = countWeek([...rows,repeated,opened,closed],week)
const pairs = tally => tally.included.map(r=>r.task+'/'+r.event).sort()
const extra = after.detail.filter(r=>r.row>=17)
console.table(extra.map(({row,event,reason,earlier})=>({row,event,reason,earlier})))
console.log(pairs(after))
assert.deepEqual(extra.map(r=>r.reason),['重复','重开','已完成过'])
assert.equal(after.count,12)
assert.deepEqual(pairs(after),pairs(before))
assert.throws(()=>countWeek([...rows,{...opened,event:'E01'}],week),/同号事件内容冲突 E01/)
