import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const doc=JSON.parse(readFileSync(process.argv[2] ?? new URL('observed.json',import.meta.url),'utf8'))
import {createHash} from 'node:crypto'
const reg=JSON.parse(readFileSync(new URL('registry.json',import.meta.url),'utf8'))
const proof=doc.proof??doc
if(doc.proof){
  assert.equal(doc.card.sha256,reg.model)
  assert.equal(doc.templateHash,reg.template)
  assert.equal(doc.window,reg.window)
}
function check({recovered,requests,wire,mode}){
  assert.equal(mode,'stable')
  assert.deepEqual(recovered.map(d=>d.path).sort(),['friday','page'])
  assert.equal(new Set(recovered.map(d=>d.task)).size,2)
  return recovered.map(({path,task,count,attempts})=>{
    const rows=requests.filter(r=>r.task===task), sent=wire.filter(r=>r.task===task)
    assert.deepEqual([count,rows.length,sent.length,attempts.length],[12,2,2,2])
    const {version,seed,temperature,prefix}=reg.stable
    for(const [i,r] of rows.entries()){
      const w=sent[i]
      assert.equal(r.model,reg.model)
      assert.equal(r.template,reg.template)
      assert.equal(r.prompt,createHash('sha256').update(prefix).digest('hex'))
      for(const x of [r,w])assert.deepEqual([x.version,x.temperature,x.seed],[version,temperature,seed])
      assert.equal(w.input,r.input)
      assert.equal(w.cachePrompt,false)
      assert.equal(attempts[i].status,'complete')
    }
    assert.notEqual(rows[0].input,rows[1].input)
    return [path,task,reg.model.slice(0,12),reg.template.slice(0,12),version,temperature,seed,
      ...rows.map(r=>r.input.slice(0,12))]
  })
}
console.table(check(proof))
const changed=structuredClone(proof)
const task=changed.recovered.find(r=>r.path==='friday').task
changed.wire.find(w=>w.task===task).version=reg.candidate.version
assert.throws(()=>check(changed),assert.AssertionError)
console.log('RECEIPT PASS 2 4')
