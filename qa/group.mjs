import { createBatch,login,request } from '../lessons/069/archive.mjs'
import expectations from '../lessons/070/expected.json' with {type:'json'}
import { resources,hash } from '../src/lineage.ts'
import { prepareGroup,leaveGroup,removeStale } from '../src/group-access.ts'
import { withdrawMinute,cleanMinute,minuteCounts } from '../src/withdrawal.ts'
import { assets } from '../workbench/workspace.mjs'
import { startTeam } from '../workbench/team.mjs'
import { openEncoder } from '../encoder/runtime.mjs'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { copyFileSync,mkdirSync,mkdtempSync,writeFileSync,readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { selectModel,build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { peakBytes } from '../scripts/peak.ts'
import { complete } from '../src/model.ts'
import { properties } from '../src/tokenizer.ts'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/group-')
assert.deepEqual(expectations.resources,resources)
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[],runs=[]
  const engine={mode:'qwen',invoke:async(messages,options)=>{
    const start=performance.now()
    const result=await complete(messages,options)
    calls.push({messages,result,ms:Math.round(performance.now()-start)})
    return result
  }}
  const encoder=await openEncoder()
  const file=name=>join(dir,name+'.sqlite')
  const open=async(name,tenant='north')=>startTeam(file(name),engine,{
    tenant,encode:encoder.encode,assets:await assets(tenant)})
  let south
  try {
    const seed=await open('source')
    const reference=new Map()
    let delivery
    try {
      const {a,receipt}=await createBatch(seed,encoder.encode)
      delivery=receipt.id
      prepareGroup(seed.db)
      for(const id of resources) {
        const row=await request(seed,a,'artifacts/'+id)
        assert.equal(row.status,200)
        reference.set(id,hash(row.body.body))
      }
      // 只复制服务停止后的干净业务状态。每个分支启动时轮换口令和会话。
      seed.db.exec('DELETE FROM personal_cache;DELETE FROM personal_versions;DELETE FROM sessions')
    } finally {await seed.close()}
    const baseline=createHash('sha256').update(readFileSync(file('source'))).digest('hex')
    south=await open('other','south')
    const other=await login(south,'author')
    for(const method of ['global','personal']) {
      copyFileSync(file('source'),file(method))
      assert.equal(createHash('sha256').update(readFileSync(file(method))).digest('hex'),baseline)
      const site=await open(method)
      try {
        const {db}=site
        const sessions=[]
        for(const person of expectations.people)
          sessions.push(person.tenant==='south'?other:await login(site,person.handle))
        site.codes.clear()
        const stages=[]
        async function matrix(phase) {
          const rows=[]
          for(const [p,person] of expectations.people.entries()) {
            for(const [i,id] of resources.entries()) {
              const expected=person[phase==='before'?'before':'after'][i]==='1'
              const result=await request(site,sessions[p],'artifacts/'+id)
              const allowed=result.status===200
              let digest=null
              if(allowed) {
                assert.equal(result.body.hit,phase!=='before')
                digest=hash(result.body.body)
                assert.equal(digest,result.body.digest)
                assert.equal(digest,reference.get(id))
              } else {
                assert.equal(result.status,person.tenant==='south'?401:403)
                assert.doesNotMatch(JSON.stringify(result.body),/PAY-103|测试组|退款|12月22日/)
              }
              rows.push({actor:person.tenant+'/'+person.handle,id,expected,status:result.status,digest,hit:result.body.hit===true,
                error:allowed&&!expected?'leak':!allowed&&expected?'miss':null})
            }
          }
          const count=code=>rows.filter(r=>r.error===code).length
          const grants=rows.filter(r=>r.status===200).length
          const inbox=await request(site,sessions[2],'deliveries/'+delivery)
          assert.equal(inbox.status,phase==='before'?200:403)
          const caches=Number(db.prepare('SELECT count(*) n FROM personal_cache').get().n)
          const member=db.prepare("SELECT 1 FROM memberships WHERE project='PAY' AND user='周'").get()
          assert.ok(member)
          assert.equal(rows.length,78)
          assert.equal(count('leak'),0)
          assert.equal(count('miss'),method==='global'&&phase!=='before'?14:0)
          stages.push({phase,hits:rows.filter(r=>r.hit).length,grants,leaks:count('leak'),misses:count('miss'),caches,stats:minuteCounts(db),rows})
        }
        await matrix('before')
        const changed=method==='global'?withdrawMinute(db):leaveGroup(db,'周')
        await matrix('blocked')
        const cleared=method==='global'?cleanMinute(db).map(r=>r.id):removeStale(db,'周')
        assert.deepEqual(changed,cleared)
        await matrix('clean')
        const deleted=stages[0].stats.bodies-stages[2].stats.bodies
        assert.equal(deleted,method==='global'?8:0)
        if(method==='personal') {
          assert.deepEqual(stages.map(r=>r.caches),[40,40,34])
          assert.deepEqual(stages[2].stats,stages[0].stats)
          assert.deepEqual(changed,['MIN','joint','minute-brief','minute-history','minute-index','weekly'])
        }
        if(method==='global') assert.deepEqual(stages.map(r=>r.caches),[40,40,20])
        runs.push({method,changed,cleared,deleted,stages})
      } finally {await site.close()}
    }
    assert.deepEqual(runs[0].stages[0].rows,runs[1].stages[0].rows)
    assert.equal(calls.length,2)
    const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
    writeFileSync('.local/group.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,runs},null,2))
    console.log('GROUP PASS',runs.flatMap(r=>r.stages.map(s=>s.grants)).join(','),calls.length)
  } finally {
    try {await south?.close()} finally {await encoder.close()}
  }
})
