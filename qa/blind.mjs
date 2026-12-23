import assert from 'node:assert/strict'
import { readFileSync,writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { selectModel,build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { properties } from '../src/tokenizer.ts'
import { complete,endpoint } from '../src/model.ts'
import { peakBytes } from '../scripts/peak.ts'
import { jobs,options,locked,qwen,tiny,sampling } from '../lessons/094/score.ts'

if(process.env.PAY_SCORE_FINAL!=='1') throw Error('只在最终评估时显式设置 PAY_SCORE_FINAL=1')
const paired=JSON.parse(readFileSync('.local/paired.json','utf8')).results
const plan=jobs()
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[]
  const data={gate:locked,sampling,build,card,weight:card.sha256,window,templateHash,readyMs,calls}
  for(const {event,method,input,messages,lookup} of plan) {
    const t=performance.now()
    const result=await complete(messages,options,60000,async(url,init)=>{
      assert.equal(url,endpoint)
      const request=JSON.parse(init.body)
      assert.deepEqual(request.messages,messages)
      return fetch(url,{...init,body:JSON.stringify({...request,...sampling})})
    })
    const ms=Math.round(performance.now()-t)
    calls.push({event,method,input,lookup,result,ms})
    writeFileSync('.local/blind.json',JSON.stringify(data,null,2))
    if(calls.length%12===0) console.log('已完成',calls.length)
  }
  data.peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
  writeFileSync('.local/blind.json',JSON.stringify(data,null,2))
  const micro=tiny(paired)
  const local=qwen(data)
  assert.equal(calls.length,60)
  assert.equal(local.length,3)
  assert.equal(micro.reports.length,2)
  console.log('BLIND PASS',calls.length,local.length,micro.reports.length)
})
