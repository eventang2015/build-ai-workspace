import assert from 'node:assert/strict'
import { readFileSync,mkdirSync,mkdtempSync,writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { build,selectModel } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { peakBytes } from '../scripts/peak.ts'
import { properties } from '../src/tokenizer.ts'
import { complete } from '../src/model.ts'
import { parse,revise,jobs } from '../lessons/100/handoff.ts'
import { candidate,verify } from '../lessons/100/check.ts'
import { desk,listen } from '../lessons/100/receiver.ts'

if(process.argv.length>3) throw Error('请指定一个匿名批次文件或 --alternate')
const alternate=process.argv[2]==='--alternate'
const path=alternate?new URL('../lessons/100/alternate.json',import.meta.url):
  process.argv[2]??new URL('../lessons/100/sample.json',import.meta.url)
const input=parse(JSON.parse(readFileSync(path,'utf8')))
const next=revise(input)
mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/defense-')
const file=join(dir,'desk.sqlite')
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[]
  async function run(b,version) {
    const {messages,options}=jobs(b)
    const start=performance.now()
    const result=await complete(messages,options)
    const row={messages,options,ms:Math.round(performance.now()-start),result}
    calls.push(row)
    writeFileSync(join(dir,'attempts.json'),JSON.stringify(calls,null,2))
    return candidate(b,version,row)
  }
  const proof={versions:[]}
  const source=desk(file)
  try {
    source.register(input)
    const first=await run(input,1)
    proof.versions.push(first)
    source.replace(next)
    const second=await run(next,2)
    proof.versions.push(second)
    const server=await listen(source,input.batch,true)
    try {
      proof.stale=(await server.send(first.body)).status
      proof.before=source.rows()
      assert.equal(proof.stale,409)
      assert.equal(proof.before,0)
      try {
        await server.send(second.body,750)
        throw Error('未观察到预期的超时')
      } catch(error) {
        if(error.name!=='TimeoutError') throw error
        proof.timeout=error.name
        proof.suspended=server.suspended()
        assert.ok(proof.suspended,'请求没有到达预定故障点')
      }
    } finally {await server.close()}
  } finally {source.close()}
  // 关闭监听与数据库后，重新从落盘数据查回结果。
  const restored=desk(file)
  try {
    const server=await listen(restored,input.batch,false)
    try {
      const found=await server.send()
      assert.equal(found.status,200)
      proof.found=found.result
      const retry=await server.send(proof.versions[1].body)
      assert.equal(retry.status,200)
      proof.retried=retry.result
      restored.revoke(input.batch)
      const closed=await server.send()
      const denied=await server.send(proof.versions[1].body)
      assert.deepEqual(closed,{status:403,result:null})
      assert.deepEqual(denied,{status:403,result:null})
      proof.closed=closed.status
      proof.denied=denied.status
      proof.total=restored.rows()
    } finally {await server.close()}
  } finally {restored.close()}
  const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
  const record={mode:'cpu',input,calls,proof,card,build,window,templateHash,readyMs,peak}
  const output=join(dir,'evidence.json')
  writeFileSync(output,JSON.stringify(record,null,2))
  console.table(verify(record,input))
  console.log('复算文件',output)
  console.log('复核提示',JSON.stringify(proof.found.body))
  if(alternate) writeFileSync('.local/alternate.json',JSON.stringify(record,null,2))
  if(!process.argv[2]) writeFileSync('.local/defense.json',JSON.stringify(record,null,2))
  console.log('DEFENSE PASS',input.batch,calls.length,proof.stale,proof.timeout,proof.total,proof.closed,proof.denied)
})
