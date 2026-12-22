import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { openEncoder } from '../../encoder/runtime.mjs'
import { openVectors, fingerprint } from '../../src/vector.ts'
import { lin, chen } from '../038/sample.ts'
import { setup, sample, version, queryBank, authorized, adopt, withdraw } from './banks.ts'
import { matchHits, replay } from './hindsight.ts'

const recording=replay()
const db=openVectors(':memory:')
try {
  const start=performance.now()
  const engine=await openEncoder()
  try {
    await setup(db,engine.encode)
    let reads=0
    await assert.rejects(authorized(chen,'personal',async()=>{reads++}),/拒绝访问/)
    assert.equal(reads,0)
    const cases=[]
    for (const [i,q] of sample.queries.entries()) {
      const raw=await queryBank(db,lin,q,engine.encode)
      const ids=raw.map(r=>r.id)
      const local=adopt(db,lin,q.bank,ids)
      const expected=q.bank==='personal'?'P1':'D2'
      assert.deepEqual(local.filter(row=>row.accepted).map(row=>row.id),[expected])
      if (q.bank==='project') assert.ok(local.some(r=>r.id==='D1' && !r.accepted))
      const external=recording?.results[i]
      const hits=external && matchHits(q.bank,external.raw)
      const service=external && hits?{
        mode:'记录回放',hits,observations:external.observations.results.map(r=>r.text),
        reflect:external.reflect.text,review:adopt(db,lin,q.bank,hits.flatMap(h=>h.id?[h.id]:[]))
      }:{mode:'待核对，缺服务记录'}
      console.log(q.id,local,service)
      cases.push({id:q.id,bank:q.bank,raw:raw.map(({id,distance})=>({id,distance})),local,service})
    }
    withdraw(db)
    const after=[]
    for (const [i,q] of sample.queries.entries()) {
      const ids=cases[i].raw.map(r=>r.id)
      const fresh=await queryBank(db,lin,q,engine.encode)
      const old=adopt(db,lin,q.bank,ids)
      const replayed=adopt(db,lin,q.bank,cases[i].service.hits?.flatMap(h=>h.id?[h.id]:[])??[])
      assert.ok([...old,...replayed].every(r=>!r.accepted))
      assert.deepEqual(fresh.map(r=>r.id),q.bank==='personal'?[]:['D1'])
      after.push({id:q.id,old,fresh:fresh.map(r=>r.id),replayed:recording?replayed:null})
    }
    const ms=Math.round(performance.now()-start)
    const record={version,fingerprint,mode:'local',reads,ms,cases,after}
    mkdirSync('.local',{recursive:true})
    writeFileSync('.local/bank-compare.json',JSON.stringify(record,null,2))
    console.log('BANK PASS','未授权读取',reads,'撤销后采用 0',ms,'ms')
  } finally {await engine.close()}
} finally {db.close()}
