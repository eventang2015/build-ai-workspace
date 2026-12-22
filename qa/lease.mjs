import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdirSync,mkdtempSync,writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { assets } from '../workbench/workspace.mjs'
import { startTeam } from '../workbench/team.mjs'
import { openEncoder } from '../encoder/runtime.mjs'
import { selectModel,build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { properties } from '../src/tokenizer.ts'
import { complete } from '../src/model.ts'
import { peakBytes } from '../scripts/peak.ts'
import { exercise } from '../lessons/073/exercise.mjs'
import { login } from '../lessons/069/archive.mjs'
import { counts } from '../lessons/071/race.mjs'
import { createBatch,request } from '../lessons/069/archive.mjs'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/lease-')
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[],proof=[]
  const engine={mode:'qwen',invoke:async(messages,options)=>{
    const start=performance.now()
    const result=await complete(messages,options)
    calls.push({messages,result,ms:Math.round(performance.now()-start)})
    return result
  }}
  const encoder=await openEncoder()
  let site
  try {
    const {encode}=encoder
    site=await startTeam(join(dir,'north.sqlite'),engine,{tenant:'north',encode,assets:await assets('north')})
    const {db}=site
    const {receipt}=await createBatch(site,encode)
    for(const [mode,handle] of [['pause','member'],['exit','reader1']]) {
      const token=await login(site,handle)
      const submit=await request(site,token,'readings',{delivery:receipt.id})
      assert.equal(submit.status,201)
      const {id}=submit.body
      const trial=await exercise(join(dir,'north.sqlite'),db,id,mode)
      const results=await request(site,token,'readings')
      assert.equal(results.status,200)
      assert.equal(results.body.length,1)
      const item=results.body[0]
      assert.equal(item.state,'complete')
      assert.equal(item.receipt,trial.receipt)
      assert.ok(item.body.includes('PAY-103'))
      proof.push(trial)
    }
    site.codes.clear()
    assert.deepEqual(counts(db),[2,2,2])
    assert.equal(calls.length,2)
    const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
    writeFileSync('.local/lease.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,proof},null,2))
    console.log('LEASE PASS',proof.map(p=>p.mode).join(','),counts(db).join(','),calls.length)
  } finally {
    try {await site?.close()} finally {await encoder.close()}
  }
})
