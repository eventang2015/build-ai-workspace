import { workspace } from '../../workbench/workspace.mjs'
import { join } from 'node:path'
import { readFileSync,writeFileSync } from 'node:fs'
import { login,request } from '../069/archive.mjs'
import { complete } from '../../src/model.ts'
import { decide,waitingForReview } from '../../src/desk-flow.ts'
import { recipients } from '../../src/approval.ts'
import assert from 'node:assert/strict'

import { deliver,inspect } from '../../src/sharing.ts'
import { withdrawLink } from '../../src/outbox.ts'
import { initSends,schedule,runNext } from './send.ts'
import { ReportDenied } from '../../src/errors.ts'

if(!process.send) throw Error('请运行 qa/mechanisms.mjs')
const [dir,phase,output,method]=process.argv.slice(2)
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
  const queued=method==='queue'
  if(queued) initSends(db)
  const state=()=>{
    const summary={
      pending:waitingForReview(db,b).map(row=>row.task),
      approvals:db.prepare('SELECT id FROM approvals').all().map(r=>r.id),
      receipts:db.prepare('SELECT id FROM deliveries').all().map(r=>r.id),
      inbox:db.prepare('SELECT count(*) n FROM inbox').get().n,
      events:db.prepare('SELECT kind FROM delivery_outbox ORDER BY rowid').all().map(r=>r.kind)
    }
    if(queued) summary.jobs=db.prepare('SELECT seq,attempts,receipt FROM send_queue').all().map(row=>({...row}))
    else assert.equal(db.prepare("SELECT name FROM sqlite_schema WHERE name='send_queue'").get(),undefined)
    return summary
  }
  let proof,attempts=0
  if(phase==='open') {
    const first=await request(site,a,'tasks',{project:'PAY',documents:['KEEP']})
    assert.equal(first.status,201)
    const {id}=first.body
    const frozen=await request(site,a,'tasks/'+id+'/v4',{note:'交付恢复实验。'})
    assert.equal(frozen.status,201)
    const base={version:4,digest:frozen.body.digest}
    decide(db,a,id,{...base,id:'start',action:'submit'})
    assert.equal(calls.length,2)
    const wait=state()
    assert.deepEqual(wait.pending,[id])
    assert.equal(wait.approvals.length+wait.receipts.length,0)
    proof={id,base,wait}
  } else {
    const {id,base,wait}=JSON.parse(readFileSync(join(dir,'open.json'))).proof
    const send={confirm:true,digest:base.digest,recipients}
    if(phase==='lost') {
      const resumed=state()
      assert.deepEqual(resumed,queued?{...wait,jobs:[]}:wait)
      assert.throws(()=>deliver(db,a,id,send),ReportDenied)
      decide(db,b,id,{...base,...send,id:'approve',action:'approve'})
      if(queued) {
        const seq=schedule(db,a,id,4,send)
        assert.equal(seq,schedule(db,a,id,4,send))
      }
      // 用当前连接上的临时触发器让首次投递中断，事务内的链接与通知也必须回滚。
      db.exec(`CREATE TEMP TRIGGER stop_inbox BEFORE INSERT ON inbox
        BEGIN SELECT RAISE(ABORT,'收件箱写入中断'); END;`)
      const client=after=>{
        attempts++
        if(queued) return runNext(db,a,after)
        const result=deliver(db,a,id,send)
        after()
        return result
      }
      const lose=()=>{throw Error('未收到回执')}
      assert.throws(()=>client(lose),/收件箱写入中断/)
      db.exec('DROP TRIGGER temp.stop_inbox')
      const failed=state()
      assert.equal(failed.approvals.length,1)
      assert.equal(failed.receipts.length+failed.inbox+failed.events.length,0)
      assert.equal(inspect(db,a,id).receipt,null)
      // 第二次已完成业务提交，在调用者保存返回值前丢弃响应。
      assert.throws(()=>client(lose),/未收到回执/)
      const lost=state()
      assert.equal(lost.receipts.length,1)
      assert.equal(lost.inbox,6)
      assert.deepEqual(lost.events,['published'])
      if(queued) {
        assert.equal(failed.jobs[0].attempts,1)
        assert.deepEqual(lost.jobs,[{...failed.jobs[0],attempts:2,receipt:null}])
      }
      proof={resumed,failed,lost}
    } else {
      const {lost}=JSON.parse(readFileSync(join(dir,'lost.json'))).proof
      assert.deepEqual(state(),lost)
      if(queued) attempts++
      const receipt=queued?runNext(db,a).id:inspect(db,a,id).receipt
      assert.equal(receipt,lost.receipts[0])
      const recovered=state()
      assert.deepEqual(recovered.receipts,[receipt])
      if(queued) {
        assert.equal(runNext(db,a),undefined)
        assert.equal(recovered.jobs[0].attempts,3)
        assert.equal(recovered.jobs[0].receipt,receipt)
      }
      const read=async()=>(await request(site,b,'deliveries/'+receipt)).status
      const before=await read()
      assert.equal(before,200)
      const event=withdrawLink(db,a,receipt)
      assert.equal(withdrawLink(db,a,receipt),event)
      const after=await read()
      assert.equal(after,403)
      const final=state()
      assert.deepEqual(final.events,['published','withdrawn'])
      assert.deepEqual(final.receipts,[receipt])
      assert.equal(final.inbox,6)
      assert.deepEqual(final.approvals,lost.approvals)
      assert.deepEqual(final.pending,[])
      proof={recovered,receipt,before,after,final}
    }
    assert.equal(calls.length,0)
  }
  writeFileSync(output,JSON.stringify({phase,pid:process.pid,calls,proof,attempts}))
} finally {
  await site.close()
  if(process.connected) process.disconnect()
}
