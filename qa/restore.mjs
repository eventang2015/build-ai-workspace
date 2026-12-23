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
import { DatabaseSync } from 'node:sqlite'
import { readFileSync,existsSync } from 'node:fs'
import { authority,digest,version } from '../src/restore.ts'
import { permission } from '../src/snapshot.ts'
import { retrieveSelected } from '../src/selection.ts'
import { seed,confirm } from '../lessons/097/seed.mjs'
import { pack,recover } from '../lessons/097/pack.mjs'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/restore-')
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[]
  const engine={mode:'qwen',invoke:async(messages,options)=>{
    const start=performance.now()
    const result=await complete(messages,options)
    calls.push({messages,result,ms:Math.round(performance.now()-start)})
    return result
  }}
  const encoder=await openEncoder()
  const live=join(dir,'before'),snapshot=join(dir,'backup'),target=join(dir,'restored')
  mkdirSync(live)
  const file=folder=>join(folder,'north.sqlite')
  const open=async folder=>startTeam(file(folder),engine,{tenant:'north',encode:encoder.encode,assets:await assets('north')})
  const ms=start=>Math.round(performance.now()-start)
  try {
    const site=await open(live)
    let sample
    try {sample=await seed(site,live)}
    finally {await site.close()}
    assert.equal(calls.length,4)
    const saving=performance.now()
    const expected=await pack(live,snapshot,card.sha256)
    const backupMs=ms(saving)
    const db=new DatabaseSync(file(live))
    let head,prior
    const path=join(dir,'latest.json')
    try {
      prior=authority(db)
      permission(db,{project:'PAY',user:'周'},sample.attachment,1,false)
      const text=authority(db)
      writeFileSync(path,text,{flag:'wx'})
      // 单独保留最新一版的期望摘要。不能从待恢复的授权文件反推。
      head=digest(text)
      assert.notEqual(head,digest(prior))
    } finally {db.close()}
    for(const record of [undefined,prior]) {
      await assert.rejects(recover(snapshot,target,expected,card.sha256,record,head,encoder.encode),/无法确认最新授权/)
      assert.ok(!existsSync(target))
    }
    const start=performance.now()
    const restored=await recover(snapshot,target,expected,card.sha256,readFileSync(path,'utf8'),head,encoder.encode)
    const storageMs=ms(start)
    assert.equal(restored.revoked,1)
    assert.deepEqual(restored.claims,sample.initial)
    assert.deepEqual(restored.first,{before:0,after:1,count:2})
    assert.deepEqual(restored.retry,{before:1,after:1,count:2})
    const reopened=await open(target)
    const ready=ms(start)
    let verified,citation
    try {
      verified=await confirm(reopened,target,sample)
      const [item]=await retrieveSelected(reopened.db,{project:'PAY',user:'林'},[sample.attachment],encoder.encode)
      assert.match(item.text,/RV84/)
      citation={id:item.id,key:item.key,version:item.version}
      assert.equal(calls.length,4)
    } finally {await reopened.close()}
    const verifiedMs=ms(start)
    const source=new DatabaseSync(file(live),{readOnly:true})
    try {assert.equal(version(source),0)}
    finally {source.close()}
    const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
    const proof={expected,backupMs,storageMs,ready,verifiedMs,missing:'停止',stale:'停止',restored,verified,citation}
    writeFileSync('.local/restore.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,proof},null,2))
    console.log('RESTORE PASS',restored.files,restored.attachments,restored.vectors,verified.results.join(','),verified.pending,verified.writes)
  } finally {await encoder.close()}
})
