import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const input = JSON.parse(readFileSync(process.argv[2] ?? new URL('observed.json',import.meta.url),'utf8'))
const {first,second} = (input.runs ?? input).find(r=>r.mode==='sqlite')
assert.deepEqual(second.ids,first.ids)
assert.deepEqual(second.ready,[true,true])
assert.equal(first.otherProject,'denied')
assert.equal(second.otherProject,'denied')
assert.ok(second.approved)
function lookup(table,id) {
  const found = table.filter(r=>r.id===id)
  assert.equal(found.length,1)
  return found[0]
}
const shuffled = second.sizes.toReversed()
for (const [i,id] of first.ids.entries()) {
  const [project,task,version,revision] = id.split('/')
  assert.equal(project,'PAY')
  assert.equal(revision,'1')
  const old = lookup(first.sizes,id)
  const current = lookup(shuffled,id)
  const row = second.business.find(r=>r.task===task)
  assert.equal(String(row.version),version)
  assert.equal(row.stage,i===0?'approved':'resubmitted')
  assert.equal(row.approval,i===0?second.approved:null)
  if (i===0) assert.ok(current.revision>old.revision)
  else assert.deepEqual(current,old)
  console.log(i+1,id,old.revision,current.revision,row.stage)
}
console.log('其他项目',second.otherProject)
