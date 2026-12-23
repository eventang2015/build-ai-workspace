import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { summarize } from './score.ts'

const [mode,file]=process.argv.slice(2)
const {rows}=JSON.parse(readFileSync(file??new URL('./observed.json',import.meta.url),'utf8'))
const summary=summarize(rows).filter(r=>r.source==='cpu')
assert.ok(summary.every(s=>s.passed===s.n))
const real=rows.filter(r=>r.source==='cpu')
const pairs=[]
for(let i=0;i<real.length;i+=2) {
  const pair=real.slice(i,i+2)
  const {id,trial,order}=pair[0]
  const ms=name=>pair.find(row=>row.mode===name).ms
  const manual=ms('manual'),framework=ms('framework')
  pairs.push({id,trial,order:order.join(' → '),manual,framework,delta:framework-manual})
}
assert.equal(pairs.length,4)
if(mode==='--show') {
  console.table(pairs)
  const mean=pairs.reduce((s,p)=>s+p.delta,0)/pairs.length
  const byMode=name=>summary.find(r=>r.mode===name).meanMs
  assert.ok(Math.abs(mean-(byMode('framework')-byMode('manual'))) < 0.0011)
  console.log('平均差值',mean,'ms')
} else console.table(pairs.map(({delta,...input})=>input))
