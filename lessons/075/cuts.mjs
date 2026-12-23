import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const doc=JSON.parse(readFileSync(process.argv[2] ?? new URL('observed.json',import.meta.url),'utf8'))
const {events}=JSON.parse(readFileSync(new URL('events.json',import.meta.url),'utf8'))
const cuts=[3,5,6,7,8]
const counts=cuts.map(k=>events.slice(0,k).filter(e=>e.type==='ActivityTaskCompleted' && e.operation==='current' && e.receipt).length)
assert.deepEqual(counts,[0,0,1,1,1])
assert.equal(events.filter(e=>e.type==='WorkflowExecutionSignaled' && e.operation==='current').length,2)
assert.equal(events[5].receipt,events.at(-1).receipt)
const {first,next}=doc.proof??doc
assert.equal(next.cursor-first.cursor,17*3600000)
assert.equal(next.calls.length,0)
const {old,approval,repeat,notApproved,delivered}=next.evidence
assert.equal(old,'VersionConflict')
assert.ok(approval && delivered && approval!==delivered)
assert.equal(approval,repeat)
assert.equal(notApproved,403)
const approved=next.waits.filter(w=>w.outcome==='approved')
assert.equal(approved.length,1)
const task=approved[0].task
assert.ok(next.waits.some(w=>w.task===task && w.version===4 && w.outcome==='returned'))
assert.ok(next.waits.some(w=>w.task!==task && w.outcome===null))
assert.deepEqual(next.approvals,[{task,version:5,id:approval}])
assert.deepEqual(next.sent,[{task,version:5,id:delivered}])
console.log('CUTS PASS',cuts.join(),counts.join(),'PAY',next.calls.length,next.approvals.length,next.sent.length)
