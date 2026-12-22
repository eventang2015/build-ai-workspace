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
import { initJobs,submitReading,readReading } from '../src/reading.ts'
import { compete,counts } from '../lessons/071/race.mjs'
import { migration,prepareQueries } from '../lessons/071/export.mjs'
import { prepareGroup,leaveGroup } from '../src/group-access.ts'
import { login } from '../lessons/069/archive.mjs'
import { MissingTask } from '../src/team.ts'
import { copyFileSync,readFileSync } from 'node:fs'
import { permission } from '../src/snapshot.ts'
import { ReportDenied } from '../src/errors.ts'
import { createBatch } from '../lessons/069/archive.mjs'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/race-')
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
  let site
  try {
    const {encode}=encoder
    site=await startTeam(join(dir,'north.sqlite'),engine,{tenant:'north',encode,assets:await assets('north')})
    const {db}=site
    const {b,receipt}=await createBatch(site,encode)
    site.codes.clear()
    prepareGroup(db)
    leaveGroup(db,'周')
    initJobs(db)
    const id=submitReading(db,b,receipt.id)
    const queries=await prepareQueries(encode)
    const original=migration(db,receipt.id,queries,join(dir,'before.json'))
    db.exec('DELETE FROM sessions')
    await site.close()
    site=null
    const source=join(dir,'north.sqlite'),path=join(dir,'experiment.sqlite')
    const sum=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
    const baseline=sum(source)
    copyFileSync(source,path)
    assert.equal(sum(path),baseline)
    const race=await compete(path,id,['A','B'],'race')
    const winner=race.find(r=>r.won)
    assert.deepEqual(winner.inside,[1,0])
    site=await startTeam(path,engine,{tenant:'north',encode,assets:await assets('north')})
    const copy=site.db
    const afterFailure=counts(copy)
    assert.deepEqual(afterFailure,[1,0,0])
    const token=await login(site,'member')
    const author=await login(site,'author')
    site.codes.clear()
    assert.throws(()=>readReading(copy,author,id),MissingTask)
    assert.equal(submitReading(copy,token,receipt.id),id)
    assert.equal(readReading(copy,token,id).state,'working')
    // 两个进程都已退出，且能证明事务回滚。此处显式恢复，不能靠猜测超时重派。
    assert.equal(copy.prepare(`UPDATE reading_jobs SET state='queued',worker=NULL WHERE id=? AND state='working'
      AND worker=? AND NOT EXISTS(SELECT 1 FROM reading_results WHERE job=?)`).run(id,winner.worker,id).changes,1)
    const [retry]=await compete(path,id,['C'],'retry')
    const result=readReading(copy,token,id)
    assert.equal(result.receipt,retry.receipt)
    assert.ok(result.body.includes('陈的阅读版')&&result.body.includes('PAY-103'))
    assert.equal(submitReading(copy,token,receipt.id),id)
    const final=counts(copy)
    assert.deepEqual(final,[1,1,1])
    const restored=migration(copy,receipt.id,queries,join(dir,'after.json'))
    assert.deepEqual(restored.checks,original.checks)
    for(const field of ['queries','versions','pages','chunks','embeddings','grants']) {
      const data=name=>JSON.parse(readFileSync(join(dir,name+'.json')))[field]
      assert.deepEqual(data('before'),data('after'))
    }
    permission(copy,{project:'PAY',user:'陈'},'MIN',1,false)
    assert.throws(()=>readReading(copy,token,id),ReportDenied)
    assert.equal(sum(source),baseline)
    assert.equal(calls.length,2)
    const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
    const proof={race,afterFailure,retry,final,original,restored}
    writeFileSync('.local/race.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,proof},null,2))
    console.log('RACE PASS',afterFailure.join(','),final.join(','),original.vectors,calls.length,dir)
  } finally {
    try {await site?.close()} finally {await encoder.close()}
  }
})
