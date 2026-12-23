import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { join } from 'node:path'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync,mkdtempSync,writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { selectModel,build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { properties } from '../src/tokenizer.ts'
import { peakBytes } from '../scripts/peak.ts'
import { report } from '../lessons/098/metrics.ts'
import { task } from '../lessons/098/stream.mjs'

mkdirSync('.local',{recursive:true})
const file=join(mkdtempSync('.local/capacity-'),'receipts.sqlite')
const elapsed=t=>Math.round(performance.now()-t)
async function child(mode) {
  const process=fork(new URL('../lessons/098/worker.mjs',import.meta.url),[file,mode],{windowsHide:true})
  const messages=[]
  process.on('message',m=>messages.push(m))
  const [code,signal]=await once(process,'exit')
  assert.equal(signal,null)
  assert.equal(code,mode==='fault'?89:0)
  return {messages,code,pid:process.pid}
}
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const start=performance.now()
  const normal=await child('normal')
  assert.deepEqual(normal.messages.map(m=>m.size),[1,2,4])
  const faultStart=performance.now()
  const stopped=await child('fault')
  const reopen=performance.now()
  const restarted=await child('restart')
  const recovery=elapsed(reopen),faultWall=elapsed(faultStart),wall=elapsed(start)
  const db=new DatabaseSync(file,{readOnly:true})
  try {
    const attempts=db.prepare('SELECT job,n,data FROM attempts ORDER BY rowid').all().map(r=>{
      const event=JSON.parse(r.data)
      assert.equal(event.key,r.job)
      assert.equal(event.accepted,isDeepStrictEqual(JSON.parse(event.content),task(event.group).expected))
      return {...event,n:r.n}
    })
    const receipts=db.prepare('SELECT r.job,r.id,r.body,j.kind FROM receipts r JOIN jobs j ON j.id=r.job ORDER BY r.rowid').all()
    for(const r of receipts) assert.deepEqual(JSON.parse(r.body),task(r.kind).expected)
    const keys=receipts.map(r=>r.job)
    const levels=normal.messages.map(({size,wall})=>{
      const match=id=>id.startsWith(size+'-')
      const runs=attempts.filter(r=>match(r.key))
      assert.deepEqual(runs.map(r=>r.group),['short','long','short','long'])
      assert.ok(runs.every(r=>r.state==='sent'&&r.n===1))
      return {size,stats:report(runs,keys.filter(match),wall)}
    })
    const failures=attempts.filter(r=>['timeout','exit'].includes(r.key))
    assert.deepEqual(failures.map(r=>[r.key,r.n,r.state]),
      [['timeout',1,'timeout'],['timeout',2,'sent'],['exit',1,'interrupted']])
    assert.ok(failures[0].timeoutAt>0)
    const reused=restarted.messages[0].reused
    assert.equal(reused,receipts.find(r=>r.job==='exit').id)
    const faults=report(failures,['timeout','exit'],faultWall)
    const summary=report(attempts,keys,wall)
    assert.equal(summary.successes,14)
    assert.equal(summary.attempts,15)
    const calls=attempts.map(r=>({ms:r.complete,result:{content:r.content,finish:'stop',
      usage:{prompt_tokens:r.input,completion_tokens:r.output}}}))
    const proof={attempts,levels,faults,summary,recovery,exitCode:stopped.code,reused,
      receipts:receipts.map(({job,id,body})=>({job,id,body}))}
    const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
    writeFileSync('.local/capacity.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,proof},null,2))
    console.log('CAPACITY PASS',levels.length,summary.attempts,summary.successes,stopped.code)
  } finally {db.close()}
})
