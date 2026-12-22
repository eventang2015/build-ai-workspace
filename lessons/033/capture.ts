import { mkdirSync, writeFileSync } from 'node:fs'
import { openReranker } from '../../encoder/cross.mjs'
import { scorer, snapshot } from '../../src/rerank.ts'
import { batches, current, query } from './sample.ts'

const cases = await batches()
const start = performance.now()
const engine = await openReranker()
try {
  const loadMs = Math.round(performance.now()-start)
  const results = []
  for (const {items,removed} of cases) {
    const rows = []
    for (const {chunk} of items) {
      const t = performance.now()
      const logit = await engine.score(query,chunk.text)
      const ms = Math.round((performance.now()-t)*10)/10
      rows.push({key:chunk.key,text:chunk.text,version:chunk.version,valid:current(chunk),logit,ms})
    }
    console.table(rows.map(({key,logit,ms})=>({key,logit,ms})))
    results.push({removed,snapshot:snapshot(query,items,current),rows})
  }
  const peakKiB = process.resourceUsage().maxRSS
  const record = {query,scorer,platform:process.platform,arch:process.arch,node:process.version,
    bytes:engine.bytes,intraOp:4,interOp:1,loadMs,peakKiB,results}
  mkdirSync('.local',{recursive:true})
  writeFileSync('.local/reranker.json',JSON.stringify(record,null,2)+'\n')
  console.log('本次实测，加载 ms',loadMs,'进程峰值 KiB',peakKiB)
} finally { await engine.close() }
