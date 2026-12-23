import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const doc=JSON.parse(readFileSync(process.argv.slice(2).find(x=>x!=='--check') ?? new URL('observed.json',import.meta.url),'utf8'))
const {rows}=doc.proof??doc
const target='MIN:1:2:line:61:90'
for(const seed of [17,29,43]){
  const set=rows.filter(row=>row.seed===seed)
  assert.equal(set.length,4)
  const decisions=set.map(({candidates,shown})=>{
    const a=candidates.map(r=>r.key), b=shown.map(r=>r.key)
    assert.ok(b.every(key=>a.includes(key)))
    console.log(a.join(),'=>',b.join())
    return !a.includes(target)?'retrieval':!b.includes(target)?'context':'再查原答'
  })
  if(process.argv.includes('--check')){
    assert.deepEqual(decisions,['再查原答','retrieval','context','再查原答'])
    console.log(seed,decisions)
  }
}
