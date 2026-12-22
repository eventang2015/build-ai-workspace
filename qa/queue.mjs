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
import { chromium } from 'playwright-core'
import { participant } from './queue-clients.mjs'
import { startWorkers } from '../workbench/workers.mjs'
import { counts } from '../lessons/071/race.mjs'
import { createBatch,request } from '../lessons/069/archive.mjs'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/queue-')
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[],errors=[]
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
    const {receipt}=await createBatch(site,encode)
    const browser=await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true})
    try {
      const people=[]
      for(const handle of ['member','reader1','reader2'])
        people.push(await participant(browser,site,handle,receipt.id,errors))
      site.codes.clear()
      const ids=[]
      for(const person of people) {
        ids.push(await person.submit())
        await person.wait('排队中')
      }
      assert.equal(await people[0].submit(),ids[0])
      assert.deepEqual(counts(db),[3,0,0])
      assert.equal(db.prepare('SELECT count(*) n FROM reading_queue').get().n,3)
      const pool=await startWorkers(join(dir,'north.sqlite'),2400)
      try {
        await Promise.all(people.slice(0,2).map(p=>p.wait('生成中')))
        await people[2].wait('排队中')
        await Promise.all(people.map(p=>p.wait('已完成')))
      } finally {await pool.close()}
      const runs=db.prepare(`SELECT job,worker,started,ended,error FROM reading_runs ORDER BY started`).all()
      assert.equal(new Set(runs.map(r=>r.worker)).size,2)
      assert.deepEqual(runs.map(r=>r.job),ids)
      assert.ok(runs.every(r=>!r.error&&r.ended>r.started))
      const overlap=Math.min(runs[0].ended,runs[1].ended)-runs[1].started
      assert.ok(overlap>0)
      const maximum=Math.max(...runs.map(r=>runs.filter(x=>x.started<=r.started&&r.started<x.ended).length))
      assert.equal(maximum,2)
      const receipts=[]
      for(const [i,person] of people.entries()) {
        const r=await request(site,person.token,'readings')
        assert.equal(r.status,200)
        assert.equal(r.body.length,1)
        const row=r.body[0]
        assert.equal(row.id,ids[i])
        assert.equal(row.state,'complete')
        assert.ok(row.body.includes(person.user+'的阅读版')&&row.body.includes('PAY-103'))
        receipts.push(row.receipt)
        await person.page.reload()
        await person.wait('已完成')
        await person.panel.getByText('打开阅读版').click()
        assert.equal(await person.panel.locator('pre').textContent(),row.body)
      }
      await people[0].panel.screenshot({path:'.local/queue.png'})
      assert.deepEqual(counts(db),[3,3,3])
      assert.equal(new Set(receipts).size,3)
      assert.equal(calls.length,2)
      assert.deepEqual(errors,[])
      const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
      const proof={runs,maximum,overlap,receipts,counts:counts(db)}
      writeFileSync('.local/queue.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,proof},null,2))
      console.log('QUEUE PASS',counts(db).join(','),maximum,overlap,calls.length)
    } finally {await browser.close()}
  } finally {
    try {await site?.close()} finally {await encoder.close()}
  }
})
