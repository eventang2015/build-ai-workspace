import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const doc=JSON.parse(readFileSync(process.argv[2] ?? new URL('observed.json',import.meta.url),'utf8'))
import { windowFor } from '../../src/subscriptions.ts'
const periods=iso=>['Asia/Shanghai','UTC'].map(zone=>
  windowFor({zone,trigger:'friday'},{id:iso,kind:'friday',at:Date.parse(iso)}))
const inputs=['2026-12-24T16:05Z','2026-12-25T01:05Z','2026-12-25T02:00Z','2026-12-25T09:05Z']
const day='2026-12-25'
const results=inputs.map(periods)
results.forEach((p,i)=>console.log(inputs[i],p))
assert.deepEqual(results,[[null,null],[day,null],[null,null],[null,day]])
assert.deepEqual(periods('2026-12-25T01:59:59.999Z'),[day,null])
const {queued,ready,counts,reminders}=doc.proof??doc
assert.deepEqual(queued.map(j=>j.period),[day,day])
assert.equal(new Set(queued.map(j=>j.user)).size,2)
assert.equal(ready.find(j=>j.user==='陈').state,'stopped')
assert.deepEqual(reminders,['林'])
assert.deepEqual(counts,[2,2,1,1,1,0,0])
console.log('CALENDAR PASS',counts.join())
