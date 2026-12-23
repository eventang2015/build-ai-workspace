import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const {before,changes,controls} = JSON.parse(readFileSync('.local/corrections.json','utf8'))
console.log('独立补录分支')
function check(label,record,version,snapshot,count,sourceVersion) {
  const {item,view} = record
  const refs = item.sections.flatMap(s=>s.facts.map(f=>f.ref)).filter(r=>r.id==='NOW')
  assert.equal(item.version,version)
  assert.equal(item.snapshot,snapshot)
  assert.equal(refs.length,2)
  assert.ok(refs.every(r=>r.version===sourceVersion))
  assert.ok(view.blocks[0].lines[0].includes('完成'+count+'项'))
  console.log(label,item.task,version,snapshot,count,'NOW v'+sourceVersion,record.digest.slice(0,12))
}
check('起点',before,4,'C51',12,1)
assert.equal(changes.length,5)
assert.equal(controls.length,5)
for (const change of changes) {
  const control = controls.find(x=>x.i===change.i)
  assert.deepEqual(change.changed,['summary','completed'])
  assert.deepEqual(control.changed,['sources'])
  check('补录 '+change.i,change.after,5,'C51-R1',15,2)
  check('措辞 '+control.i,control.after,5,'C51',12,1)
  assert.notEqual(change.after.digest,control.after.digest)
  assert.ok(change.after.view.blocks[2].lines[0].includes('共15项'))
}
