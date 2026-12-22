import { workspace } from '../../workbench/workspace.mjs'
import { join } from 'node:path'
import { readFileSync,writeFileSync } from 'node:fs'
import { login,request } from '../069/archive.mjs'
import { complete } from '../../src/model.ts'
import { decide,waitingForReview } from '../../src/desk-flow.ts'
import { recipients } from '../../src/approval.ts'
import { VersionConflict } from '../../src/wording.ts'
import assert from 'node:assert/strict'

if(!process.send) throw Error('请运行 qa/overnight.mjs')
const [dir,phase,output]=process.argv.slice(2)
const calls=[]
const model={mode:'qwen',invoke:async(messages,options)=>{
  if(phase!=='open') throw Error('恢复时不应重新请求推理')
  const start=performance.now()
  const result=await complete(messages,options)
  calls.push({messages,result,ms:Math.round(performance.now()-start)})
  return result
}}
const site=await workspace(join(dir,'north.sqlite'),model,'north')
try {
  const a=await login(site,'author'),b=await login(site,'member')
  site.codes.clear()
  const {db}=site
  // 只把测试时间交给等待记录和查询。会话校验、业务收据和系统时钟仍使用机器时间。
  const cursor=Date.parse(phase==='open'?'2026-12-23T16:00:00+08:00':'2026-12-24T09:00:00+08:00')
  const now=()=>cursor
  const pending=()=>waitingForReview(db,b,now)
  const perform=(token,id,event)=>decide(db,token,id,event,now)
  const summary=()=>({
    approvals:db.prepare('SELECT task,version,id FROM approvals ORDER BY rowid').all(),
    sent:db.prepare('SELECT task,version,id FROM deliveries ORDER BY rowid').all(),
    waits:db.prepare('SELECT task,version,reason,since,resolved,outcome FROM approval_waits ORDER BY rowid').all()
  })
  async function submit(key) {
    const response=await fetch(site.origin+'/api/tasks',{method:'POST',redirect:'error',
      headers:{Origin:site.origin,'Content-Type':'application/json',Authorization:'Bearer '+a,'Idempotency-Key':key},
      body:JSON.stringify({project:'PAY',documents:['KEEP']})})
    assert.equal(response.status,201)
    const {id}=await response.json()
    const edition=await request(site,a,'tasks/'+id+'/v4',{note:'按本期工单和事件整理。'})
    assert.equal(edition.status,201)
    const base={version:4,digest:edition.body.digest}
    perform(a,id,{...base,id:'send',action:'submit'})
    return {id,base}
  }
  let evidence
  if(phase==='open') {
    const {id,base}=await submit('return-and-wait')
    perform(b,id,{...base,id:'back',action:'return',reason:'先补交样约定'})
    const updated=perform(a,id,{...base,id:'supply',action:'supply',document:'MIN'}).current
    const spare=await submit('still-pending')
    const list=pending()
    assert.deepEqual(list.map(x=>x.version).sort(),[4,5])
    assert.equal(calls.length,4)
    assert.deepEqual(summary().approvals,[])
    assert.deepEqual(summary().sent,[])
    evidence={id,base,revision:{version:updated.version,digest:updated.digest},spare,list}
  } else {
    const previous=JSON.parse(readFileSync(join(dir,'open.json'))).evidence
    const {id,base,revision,spare}=previous
    const list=pending()
    assert.deepEqual(list,previous.list.map(x=>({...x,elapsed:17*3600000})))
    const signal={id:'current',action:'approve',confirm:true,recipients}
    assert.throws(()=>perform(b,id,{...signal,...base,id:'old'}),VersionConflict)
    assert.deepEqual(summary().approvals,[])
    assert.deepEqual(pending(),list)
    const input={...signal,...revision}
    const once=perform(b,id,input)
    const replay=perform(b,id,input)
    assert.equal(once.current.version,5)
    assert.deepEqual(once,replay)
    assert.equal(summary().approvals.length,1)
    assert.equal(summary().sent.length,0)
    const deliveries=async(task,ref)=>request(site,a,'threads/'+task+'/'+ref.version+'/deliver',
      {digest:ref.digest,confirm:true,recipients})
    const blocked=await deliveries(spare.id,spare.base)
    assert.equal(blocked.status,403)
    const sent=await deliveries(id,revision)
    assert.equal(sent.status,201)
    assert.deepEqual(await deliveries(id,revision),sent)
    assert.equal(summary().sent.length,1)
    assert.equal(summary().sent[0].task,id)
    assert.equal(summary().sent[0].version,5)
    assert.equal((await request(site,b,'deliveries/'+sent.body.id)).status,200)
    assert.deepEqual(pending().map(t=>t.task),[spare.id])
    assert.equal(calls.length,0)
    evidence={list,old:'VersionConflict',approval:once.result.approval,repeat:replay.result.approval,
      notApproved:blocked.status,delivered:sent.body.id}
  }
  writeFileSync(output,JSON.stringify({phase,pid:process.pid,cursor,calls,evidence,...summary()}))
} finally {
  await site.close()
  if(process.connected) process.disconnect()
}
