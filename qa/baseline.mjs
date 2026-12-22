import assert from 'node:assert/strict'
import { existsSync,mkdirSync,readFileSync,renameSync,writeFileSync } from 'node:fs'
import { createHash,randomUUID } from 'node:crypto'
import { selectModel,build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { properties } from '../src/tokenizer.ts'
import { complete,endpoint } from '../src/model.ts'
import { peakBytes } from '../scripts/peak.ts'
import { fingerprint } from '../lessons/018/score.ts'
import { dev,manifest,messages,options,score,collect,sampling } from '../lessons/087/score.ts'

mkdirSync('.local',{recursive:true})
const target='.local/baseline.json'
const arg=process.argv.slice(2).join(' ')
if(!['','--batch','--resume'].includes(arg)) throw Error('仅支持 --batch 或 --resume')
if(arg==='--resume'&&!existsSync(target)) throw Error('缺少断点')
if(arg!=='--resume'&&existsSync(target)) throw Error('已有记录，请保留旧文件，续跑用 --resume')
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  assert.equal(window,2048)
  const templateHash=createHash('sha256').update(template).digest('hex')
  const data=arg==='--resume'?JSON.parse(readFileSync(target,'utf8')):
    {card,build,window,weight:card.sha256,templateHash,manifest,readyMs:0,peak:null,sessions:[],calls:[]}
  assert.equal(templateHash,data.templateHash)
  assert.equal(window,data.window)
  const done=collect(data)
  const jobs=dev.filter(d=>!done.has(d.id))
  if(jobs.length) {
    data.readyMs+=readyMs
    const session={readyMs,from:done.size,count:0,peak:null}
    data.sessions.push(session)
    for(const d of jobs.slice(0,arg==='--batch'?10:jobs.length)) {
      const input=messages(d)
      const start=performance.now()
      const result=await complete(input,options,60000,async(url,init)=>{
        assert.equal(url,endpoint)
        const request=JSON.parse(init.body)
        assert.deepEqual(request.messages,input)
        return fetch(url,{...init,body:JSON.stringify({...request,...sampling})})
      })
      const ms=Math.round(performance.now()-start)
      data.calls.push({id:d.id,inputHash:fingerprint(input),result,ms})
      session.count++
      if(session.count%10===0||data.calls.length===100) {
        session.peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
        data.peak=session.peak?Math.max(data.peak??0,session.peak):null
        console.log('已请求',data.calls.length)
      }
      const temp=target+'.'+randomUUID()
      writeFileSync(temp,JSON.stringify(data,null,2),{flag:'wx'})
      renameSync(temp,target)
      collect(data)
    }
  }
  if(data.calls.length<100) {
    assert.throws(()=>score(data),/只跑了一部分/)
    console.log('BATCH PASS',data.calls.length,'未汇总')
    return
  }
  const {all,needEvidence}=score(data)
  assert.equal(all.ordinary.accuracy,0.95)
  assert.equal(all.ordinary.recall,0)
  assert.equal(needEvidence.length,4)
  console.log('BASELINE PASS',all.model.n,all.ordinary.fn,needEvidence.length,'新增',jobs.length)
})
