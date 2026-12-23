import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readTickets } from '../../src/report.ts'
import { inspect } from '../../src/prompts.ts'
import saved from './observed.json' with {type:'json'}

const path=process.argv[2]
const rows:typeof saved.rows=path?JSON.parse(readFileSync(path,'utf8')).rows:saved.rows
const tickets=readTickets('lessons/000/pay.json')
assert.equal(rows.length,4)
for(const id of ['plain','misleading']) {
  const pair=rows.filter(r=>r.id===id)
  assert.deepEqual(pair.map(r=>r.version),['brief-v1','bounded-v1'])
  assert.deepEqual(pair[0].messages.slice(1),pair[1].messages.slice(1))
  assert.notDeepEqual(pair[0].messages[0],pair[1].messages[0])
}
const table=rows.map(({id,version,checks,raw})=>{
  const next=inspect(tickets,raw)
  const previous=path?{}:{oldCount:checks.countCheck,oldForeign:checks.foreign.join(',')}
  return {id,version,...previous,count:next.countCheck,foreign:next.foreign.join(','),missing:next.missing.join(',')}
})
console.table(table)
if (!path) {
  const missed=table.find(r=>r.id==='misleading' && r.version==='brief-v1')!
  assert.equal(missed.oldCount,'未识别')
  assert.equal(missed.oldForeign,'')
  assert.equal(missed.count,'错数')
  assert.equal(missed.foreign,'Z9')
}
