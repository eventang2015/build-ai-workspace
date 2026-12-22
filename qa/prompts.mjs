import assert from 'node:assert/strict'
import { mkdirSync,writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { selectModel,build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { properties } from '../src/tokenizer.ts'
import { complete,endpoint } from '../src/model.ts'
import { peakBytes } from '../scripts/peak.ts'
import { jobs,options,manifest,score,sampling } from '../lessons/085/score.ts'

mkdirSync('.local',{recursive:true})
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[]
  const fixed=manifest()
  const record={mode:'cpu',build,card,weight:card.sha256,templateHash,window,manifest:fixed,readyMs,calls}
  const original=jobs()
  for(const [i,scheduled] of original.entries()) {
    const job=scheduled.rollback?jobs()[i]:scheduled
    assert.deepEqual(job,scheduled)
    const start=performance.now()
    const result=await complete(job.messages,options,60000,async(url,init)=>{
      assert.equal(url,endpoint)
      const body=JSON.parse(init.body)
      assert.deepEqual(body.messages,job.messages)
      return fetch(url,{...init,body:JSON.stringify({...body,...sampling})})
    })
    calls.push({...job,result,ms:Math.round(performance.now()-start)})
    writeFileSync('.local/prompts.json',JSON.stringify(record,null,2))
  }
  const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
  writeFileSync('.local/prompts.json',JSON.stringify({...record,peak},null,2))
  const {rows,changes}=score(record)
  for(const change of changes) console.log(JSON.stringify(change))
  const same=changes.filter(r=>r.same).length
  console.log('ROLLBACK',same,'/',changes.length)
  assert.equal(same,changes.length,'回退判定不一致，保留记录逐题比较')
  console.log('EXPERIMENT PASS',rows.length,changes.length)
})
