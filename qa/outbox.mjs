import { setTimeout as sleep } from 'node:timers/promises'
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
import { DatabaseSync } from 'node:sqlite'
import { launchRelay } from '../workbench/relay-start.mjs'
import { pending,withdrawLink } from '../src/outbox.ts'
import { ReportDenied } from '../src/errors.ts'
import { createBatch,request } from '../lessons/069/archive.mjs'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/outbox-')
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
    const {a,b,receipt}=await createBatch(site,encode)
    site.codes.clear()
    const source=join(dir,'north.sqlite')
    const main=join(dir,'inbox.sqlite'),reverse=join(dir,'late.sqlite')
    const notice=pending(db)
    assert.equal(notice.delivery,receipt.id)
    async function poll(mode) {
      const target=mode==='reverse'?reverse:main
      const handle=launchRelay(source,target,mode)
      let data
      try {
        if(mode==='loop') {
          const limit=Date.now()+30000
          while(pending(db)&&Date.now()<limit) await sleep(100)
          assert.equal(pending(db),undefined)
        }
      } finally {data=await handle.close()}
      const other=new DatabaseSync(target,{readOnly:true})
      try {
        const stage={mode,...data,
          waiting:db.prepare('SELECT count(*) n FROM delivery_outbox WHERE receipt IS NULL').get().n,
          seen:other.prepare('SELECT revision,receipt,applied FROM seen ORDER BY rowid').all(),
          current:other.prepare('SELECT revision,active,writes FROM notifications').get()??null}
        stages.push(stage)
        return stage
      } finally {other.close()}
    }
    const first=await poll('before')
    assert.equal(first.waiting,1)
    assert.equal(first.current,null)
    const lost=await poll('after')
    assert.equal(lost.waiting,1)
    assert.equal(lost.current.active,1)
    const recovered=await poll('drain')
    assert.equal(recovered.waiting,0)
    assert.deepEqual(recovered.current,lost.current)
    assert.equal(recovered.current.writes,1)
    assert.equal(recovered.results[0].state,'duplicate')
    assert.equal(recovered.results[0].receipt,lost.results[0].receipt)
    assert.equal(db.prepare('SELECT receipt FROM delivery_outbox WHERE id=?').get(notice.id).receipt,
      lost.results[0].receipt)
    assert.throws(()=>withdrawLink(db,b,receipt.id),ReportDenied)
    const revoked=withdrawLink(db,a,receipt.id)
    assert.equal(withdrawLink(db,a,receipt.id),revoked)
    assert.equal((await request(site,b,'deliveries/'+receipt.id)).status,403)
    assert.deepEqual((await request(site,b,'deliveries')).body,[])
    const closed=await poll('loop')
    assert.equal(closed.waiting,0)
    assert.equal(closed.current.active,0)
    assert.equal(closed.current.writes,2)
    const late=await poll('reverse')
    assert.deepEqual(late.results.map(r=>r.state),['applied','stale'])
    assert.equal(late.current.active,0)
    assert.equal(late.current.writes,1)
    assert.equal(late.seen.length,2)
    assert.equal((await request(site,b,'deliveries/'+receipt.id)).status,403)
    assert.equal(db.prepare('SELECT count(*) n FROM deliveries').get().n,1)
    assert.equal(calls.length,2)
    const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
    writeFileSync('.local/outbox.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,stages},null,2))
    console.log('OUTBOX PASS',stages.map(s=>s.waiting).join(','),late.results[1].state,calls.length)
  } finally {
    try {await site?.close()} finally {await encoder.close()}
  }
})
