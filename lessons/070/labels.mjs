import assert from 'node:assert/strict'
import expected from './expected.json' with {type:'json'}
import { readFileSync } from 'node:fs'
const {runs} = JSON.parse(readFileSync(process.argv[2] ?? new URL('observed.json',import.meta.url),'utf8'))
const truth = new Map()
for (const p of expected.people) {
  for (const [i,id] of expected.resources.entries()) {
    const pair = p.before[i]+p.after[i]
    const kind = {'00':'原无权','10':'应撤','11':'保留'}[pair]
    assert.ok(kind)
    truth.set(p.tenant+'/'+p.handle+' '+id,kind)
  }
}
const eight = [...truth].filter(([k])=>k.startsWith('north/reader1 ') && !/ REQ$| refund-/.test(k))
console.table(eight.map(([key,kind])=>({key,kind})))
assert.equal(eight.length,8)
assert.equal(eight.filter(([,v])=>v==='应撤').length,6)
for (const run of runs) {
  for (const stage of run.stages.filter(s=>s.phase!=='before')) {
    const counts = {原无权:0,应撤:0,保留:0,误拒:0,越权:0}
    const visited = new Set()
    for (const row of stage.rows) {
      const key = row.actor+' '+row.id
      const kind = truth.get(key)
      assert.ok(kind && !visited.has(key))
      visited.add(key)
      counts[kind]++
      if (kind==='保留' && row.status!==200) counts.误拒++
      if (kind!=='保留' && row.status===200) counts.越权++
    }
    assert.deepEqual(counts,{原无权:38,应撤:6,保留:34,误拒:run.method==='global'?14:0,越权:0})
    console.log(run.method,stage.phase,counts)
  }
}
