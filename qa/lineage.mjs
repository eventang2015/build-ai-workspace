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
import { hash,resources } from '../src/lineage.ts'
import { withdrawMinute,cleanMinute,minuteCounts } from '../src/withdrawal.ts'
import { recall } from '../src/semantic.ts'
import { nearest } from '../src/vector.ts'
import { team } from '../src/library.ts'
import { createBatch,memoryQuery,request } from '../lessons/069/archive.mjs'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/lineage-')
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[],stages=[]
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
    const {a,b,task,receipt,memory}=await createBatch(site,encode)
    site.codes.clear()
    const expected=['MIN','minute-index','minute-memory','minute-history','minute-context','minute-brief','weekly','joint']
    const original=new Map()
    const vector=await encode(memoryQuery)
    async function inspect(phase) {
      const before=phase==='before'
      const checks=[]
      for(const id of resources) {
        const r=await request(site,a,'artifacts/'+id)
        assert.equal(r.status,before||!expected.includes(id)?200:403,id)
        if(r.status===200) {
          const digest=hash(r.body.body)
          assert.equal(digest,r.body.digest)
          if(before) original.set(id,digest)
          else assert.equal(digest,original.get(id))
          if(id==='refund-history') assert.match(r.body.body,/原始订单号及退款状态/)
          checks.push({id,status:r.status,digest})
        } else {
          assert.deepEqual(r.body,{message:'无访问权',statusCode:403})
          checks.push({id,status:r.status})
        }
      }
      const inbox=await request(site,b,'deliveries/'+receipt.id)
      const edition=await request(site,a,'tasks/'+task+'/v4')
      assert.equal(inbox.status,before?200:403)
      assert.equal(edition.status,before?200:403)
      const hits=nearest(db,{...team,ids:['MIN']},vector,3)
      const remembered=await recall(db,{project:'PAY',user:'林'},memoryQuery,encode)
      assert.equal(hits.length>0,before)
      assert.equal(remembered.ids.includes(memory),before)
      const stats=minuteCounts(db)
      assert.equal(stats.vectors,stats.chunks)
      assert.equal(stats.vectors>0,phase!=='clean')
      assert.equal(stats.memories,phase==='clean'?0:1)
      assert.equal(stats.bodies,phase==='clean'?5:13)
      stages.push({phase,stats,hits:hits.length,recalled:remembered.ids.length,
        inbox:inbox.status,edition:edition.status,checks})
    }
    await inspect('before')
    db.exec("DELETE FROM dependencies WHERE child='joint' AND parent='minute-brief'")
    assert.equal((await request(site,a,'artifacts/joint')).status,403)
    db.exec("INSERT INTO dependencies VALUES('joint','minute-brief',1)")
    const targets=withdrawMinute(db)
    assert.deepEqual(targets,expected.sort())
    await inspect('blocked')
    const receipts=cleanMinute(db)
    assert.deepEqual(receipts.map(r=>r.id),targets)
    const before=stages[1].stats
    for(const {id,rows_removed} of receipts) {
      const linked=id==='minute-index'?before.chunks+before.vectors:id==='minute-memory'?before.memories:0
      assert.equal(rows_removed,1+linked,id)
    }
    assert.deepEqual(cleanMinute(db),receipts)
    await inspect('clean')
    assert.equal(calls.length,2)
    const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
    writeFileSync('.local/lineage.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,stages,receipts},null,2))
    console.log('LINEAGE PASS',stages.map(s=>s.checks.filter(c=>c.status===200).length).join(','),receipts.length,calls.length)
  } finally {
    try {await site?.close()} finally {await encoder.close()}
  }
})
