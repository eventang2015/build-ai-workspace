import assert from 'node:assert/strict'
import { mkdirSync,writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { selectModel,build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { properties } from '../src/tokenizer.ts'
import { complete } from '../src/model.ts'
import { peakBytes } from '../scripts/peak.ts'
import { evidence,manifest,schedule,assess,options } from '../lessons/082/score.ts'

mkdirSync('.local',{recursive:true})
const card=selectModel()
const source=await evidence()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const record={mode:'cpu',manifest:manifest(source.verified),card,build,window,templateHash,readyMs,calls:[]}
  for(const {id,messages} of schedule(source.verified)) {
    const start=performance.now()
    const result=await complete(messages,options)
    record.calls.push({id,messages,ms:Math.round(performance.now()-start),result})
  }
  const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
  writeFileSync('.local/grades.json',JSON.stringify({...record,peak},null,2))
  const rows=assess(record,source)
  console.table(rows)
  assert.deepEqual(rows.filter(r=>r.decision==='复核通过').map(r=>r.id),['P8','L7'])
  console.log('JUDGE PASS',rows.length,rows.map(r=>r.model).join(','),rows.filter(r=>r.disputed).length)
})
