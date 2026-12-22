import expected from './expected.json' with {type:'json'}
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const {runs}=JSON.parse(readFileSync(process.argv[2]??new URL('./observed.json',import.meta.url),'utf8'))
assert.deepEqual(runs.map(r=>r.method),['global','personal'])
assert.equal(expected.resources.length,13)
assert.equal(expected.people.length,6)
const reference=new Map()
const totals=[]
for(const run of runs) {
  assert.deepEqual(run.stages.map(s=>s.phase),['before','blocked','clean'])
  for(const stage of run.stages) {
    const before=stage.phase==='before'
    const global=run.method==='global'&&!before
    const rows=new Map(stage.rows.map(r=>[r.actor+' '+r.id,r]))
    assert.equal(stage.rows.length,78)
    assert.equal(rows.size,78)
    let leaks=0,misses=0,grants=0,hits=0
    for(const p of expected.people) for(const [i,id] of expected.resources.entries()) {
      const key=p.tenant+'/'+p.handle+' '+id
      const actual=rows.get(key)
      assert.ok(actual,key)
      const target=(before?p.before:p.after)[i]==='1'
      assert.equal(target,actual.expected,key)
      const ok=actual.status===200
      if(ok) {
        grants++
        assert.match(actual.digest,/^[0-9a-f]{64}$/)
        if(!reference.has(id)) reference.set(id,actual.digest)
        assert.equal(actual.digest,reference.get(id),key)
        if(!target) leaks++
      } else {
        assert.equal(actual.status,p.tenant==='south'?401:403,key)
        assert.equal(actual.digest,null,key)
        if(target) misses++
      }
      assert.equal(actual.hit,ok&&!before,key)
      if(actual.hit) hits++
      assert.equal(actual.error,ok===target?null:ok?'leak':'miss',key)
    }
    assert.deepEqual([leaks,misses,hits,grants],[stage.leaks,stage.misses,stage.hits,stage.grants])
    assert.deepEqual([leaks,misses,grants],[0,global?14:0,before?40:global?20:34])
    assert.equal(stage.caches,stage.phase==='clean'?grants:40)
    assert.equal(stage.stats.bodies,global&&stage.phase==='clean'?5:13)
    if(run.method==='personal') assert.deepEqual(stage.stats,run.stages[0].stats)
    totals.push([run.method,stage.phase,grants,leaks,misses,hits])
  }
  assert.equal(run.deleted,run.stages[0].stats.bodies-run.stages[2].stats.bodies)
  assert.equal(run.deleted,run.method==='global'?8:0)
  assert.deepEqual(run.changed,run.cleared)
  if(run.method==='personal') {
    const person=expected.people.find(p=>p.handle==='reader1'&&p.tenant==='north')
    const target=expected.resources.filter((_,i)=>person.before[i]==='1'&&person.after[i]==='0')
    assert.deepEqual(run.changed,target.sort())
  } else assert.deepEqual(run.changed,['MIN','joint','minute-brief','minute-context','minute-history','minute-index','minute-memory','weekly'])
}
assert.equal(reference.size,13)
console.table(totals)
console.log('MATRIX PASS 468')
