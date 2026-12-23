import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const doc = JSON.parse(readFileSync(process.argv[2] ?? new URL('observed.json',import.meta.url),'utf8'))
const trials = doc.proof ?? doc
function fault(r) {
  assert.ok(r.healthy.beat>r.healthy.started)
  if (r.mode==='pause') {
    assert.ok(r.ticks>0 && r.stale?.denied)
  } else {
    assert.ok(Array.isArray(r.signal) && r.signal.length===2,'缺退出记录')
    const [code,signal] = r.signal
    assert.ok(signal || (Number.isInteger(code) && code!==0))
  }
}
assert.deepEqual(trials.map(t=>t.mode),['pause','exit'])
for (const t of trials) {
  fault(t)
  assert.equal(t.first.lease.id,t.second.lease.id)
  assert.equal(t.current.job,t.first.lease.id)
  assert.deepEqual([t.first.lease.attempt,t.second.lease.attempt,t.current.attempt],[1,2,2])
  assert.equal(t.history.length,1)
  assert.equal(t.history[0].reason,'expired')
  assert.ok(t.history[0].ended>=t.before.expires)
  assert.ok(t.current.started>=t.before.expires)
  assert.ok(t.current.worker==='B' && t.current.ended && t.receipt)
  console.log(t.mode,'接管晚于到期毫秒数',t.current.started-t.before.expires,'回执',t.receipt)
}
assert.throws(()=>fault({...trials[1],signal:null}),/缺退出记录/)
console.log('副本缺退出记录，故障证据不足')
