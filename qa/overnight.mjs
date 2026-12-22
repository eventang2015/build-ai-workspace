import { shift } from '../lessons/075/clock.mjs'
import { withModel } from '../scripts/session.ts'
import { selectModel,build } from '../scripts/local.ts'
import { properties } from '../src/tokenizer.ts'
import { peakBytes } from '../scripts/peak.ts'
import { createHash } from 'node:crypto'
import { mkdirSync,mkdtempSync,writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/overnight-')
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const {calls,...first}=await shift(dir,'open')
  const next=await shift(dir,'resume')
  assert.equal(next.cursor-first.cursor,17*3600000)
  assert.equal(next.calls.length,0)
  assert.equal(next.approvals.length,1)
  assert.equal(next.sent.length,1)
  assert.deepEqual(next.waits.map(w=>w.outcome),['returned','approved',null])
  const proof={first,next}
  const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
  writeFileSync('.local/overnight.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,proof},null,2))
  console.log('OVERNIGHT PASS 17',calls.length,next.calls.length,next.approvals.length,next.sent.length)
})
