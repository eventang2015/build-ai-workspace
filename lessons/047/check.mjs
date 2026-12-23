import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { withModel } from '../../scripts/session.ts'
import { selectModel, build } from '../../scripts/local.ts'
import { peakBytes } from '../../scripts/peak.ts'
import { properties } from '../../src/tokenizer.ts'
import { local } from '../../src/application.ts'
import { fixed } from '../046/sample.mjs'
import { startTeam } from '../../workbench/team.mjs'

mkdirSync('.local',{recursive:true})
async function check(engine,concurrency=8) {
  const path=join(mkdtempSync('.local/replay-'),'team.sqlite')
  const calls=[]
  const measured={mode:engine.mode,invoke:async(messages,options)=>{
    assert.equal(site.db.isTransaction,false)
    const start=performance.now()
    const result=await engine.invoke(messages,options)
    calls.push({messages,result,ms:Math.round(performance.now()-start)})
    return result
  }}
  let site=await startTeam(path,measured)
  const api=async(path,body,token,key)=>{
    const res=await fetch(site.origin+'/api/'+path,{method:body?'POST':'GET',
      headers:{Origin:site.origin,'Content-Type':'application/json',
        ...(token?{Authorization:'Bearer '+token}:{}),...(key?{'Idempotency-Key':key}:{})},
      body:body?JSON.stringify(body):undefined})
    return {status:res.status,data:await res.json()}
  }
  const login=async handle=>{
    const r=await api('login',{handle})
    assert.equal(r.status,201)
    return r.data.token
  }
  const totals=()=>site.db.prepare('SELECT (SELECT count(*) FROM tasks_weekly) AS tasks,(SELECT count(*) FROM drafts) AS drafts').get()
  try {
    const a=await login('author')
    const b=await login('member')
    const g=await login('guest')
    assert.equal(new Set([a,b,g]).size,3)
    const input={project:'PAY'}
    const post=(owner=a,body=input)=>api('tasks',body,owner,'week-51')
    assert.equal((await api('tasks',input)).status,401)
    assert.equal((await post(g)).status,403)
    assert.equal((await post(b,{...input,user:'林'})).status,400)
    assert.equal(calls.length,0)
    const batch=await Promise.all(Array.from({length:concurrency},()=>post()))
    for(const r of batch) assert.equal(r.status,201,JSON.stringify(r.data))
    const ids=new Set(batch.map(r=>r.data.id))
    assert.equal(ids.size,1)
    const id=batch[0].data.id
    const read=token=>api('tasks/'+id,undefined,token)
    const first=(await read(a)).data
    assert.equal(first.state,'ready')
    assert.equal(first.draft.count,12)
    assert.equal(first.draft.mode,engine.mode)
    assert.equal(calls.length,3)
    assert.deepEqual({...totals()},{tasks:1,drafts:1})
    assert.equal((await post(a,{...input,first:'risk'})).status,409)
    for(const other of [b,g]) {
      const denied=await read(other)
      assert.equal(denied.status,404)
      assert.doesNotMatch(JSON.stringify(denied.data),/PAY|私稿|12项|来源/)
    }
    await site.close()
    site=undefined
    site=await startTeam(path,measured)
    const again=await post()
    assert.deepEqual(again.data,first)
    assert.deepEqual((await read(a)).data,first)
    assert.equal(calls.length,3)
    assert.deepEqual({...totals()},{tasks:1,drafts:1})
    assert.equal((await api('logout',{},a)).status,201)
    assert.equal((await read(a)).status,401)
    assert.deepEqual((await read(await login('author'))).data,first)
    const states=batch.map(r=>r.data.state)
    console.log('TASK PASS',engine.mode,states.join(','),'重启复用',totals(),'生成调用',calls.length)
    return {states,first,calls,totals:totals()}
  } finally {await site?.close()}
}

const args=process.argv.slice(2)
if (args.length && (args[0]!=='--fixed' || args.length>2 ||
    (args.length===2 && !/^(?:[1-9]|1[0-6])$/.test(args[1])))) {
  throw Error('可用 --fixed 或 --fixed 1 到 16 的整数')
}
const contract=await check(fixed,args.length===2?Number(args[1]):8)
if(!args.length) {
  const card=selectModel()
  await withModel(card,async(readyMs,pid)=>{
    const {window,template}=await properties()
    const templateHash=createHash('sha256').update(template).digest('hex')
    const real=await check(local)
    const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
    writeFileSync('.local/tasks.json',JSON.stringify({card,build,readyMs,window,templateHash,peak,contract,real},null,2))
  })
}
