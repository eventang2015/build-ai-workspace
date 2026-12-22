import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const dir=process.argv[2]
if(!dir) throw Error('请传入 qa/race.mjs 打印的实验目录')
const vec=v=>{
  const b=Buffer.from(v,'base64')
  assert.equal(b.byteLength,2048)
  return Array.from({length:512},(_,i)=>b.readFloatLE(4*i))
}
const dot=(x,y)=>x.reduce((n,v,i)=>n+v*y[i],0)
for(const name of ['before','after']){
  const d=JSON.parse(readFileSync(dir+'/'+name+'.json'))
  let max=0,total=0
  for(const check of d.checks) for(const [i,q] of d.queries.entries()){
    const x=vec(q.value)
    const nearest=d.embeddings.filter(r=>check.visible.includes(r.key.split(':')[0])).map(r=>{
      const y=vec(r.value)
      return {key:r.key,dist:1-dot(x,y)/Math.sqrt(dot(x,x)*dot(y,y))}
    }).sort((a,b)=>a.dist-b.dist||(a.key<b.key?-1:a.key>b.key?1:0))
    for(const [k,hit] of check.lists[i].entries()){
      assert.equal(nearest[k].key,hit.key)
      max=Math.max(max,Math.abs(nearest[k].dist-hit.distance))
      total++
    }
  }
  assert.equal(total,12)
  assert.ok(max<1e-6,'距离差超过本次练习的排查线')
  console.log('VECTOR PASS',name,total,max)
}
