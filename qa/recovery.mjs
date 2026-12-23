import { DatabaseSync } from 'node:sqlite'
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
import { cancelByOperator,releaseHeld } from '../src/reading-failure.ts'
import { dispatch,untilDue } from '../lessons/074/run.mjs'
import { login } from '../lessons/069/archive.mjs'
import { counts } from '../lessons/071/race.mjs'
import { createBatch,request } from '../lessons/069/archive.mjs'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/recovery-')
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
      const path=join(dir,'north.sqlite')
      const attempts=[]
      const scenarios=[]
      const run=async(id,mode,status,interrupt)=>{
        const {result,calls}=await dispatch(path,mode,interrupt)
        assert.equal(result.job.id,id)
        assert.equal(result.state,status)
        assert.equal(result.job.attempt,calls[0].attempt)
        attempts.push({id,status,...calls[0]})
      }
      const submit=async handle=>{
        const token=await login(site,handle)
        const r=await request(site,token,'readings',{delivery:receipt.id})
        assert.equal(r.status,201)
        return r.body.id
      }
      const single=await submit('member')
      await run(single,'timeout','retry')
      assert.equal(await untilDue(db,single),500)
      await run(single,'ok','complete')
      const wrong=await submit('reader1')
      await run(wrong,'invalid','invalid')
      const owner=await participant(browser,site,'reader2',receipt.id,errors)
      const held=await owner.submit()
      for(const expected of ['retry','retry','manual']) {
        await run(held,'timeout',expected)
        if(expected==='retry') assert.equal(await untilDue(db,held),expectedDelay())
      }
      function expectedDelay() {return attempts.filter(a=>a.id===held).length===1?500:1000}
      await owner.wait('待人工接管')
      await owner.panel.getByText('处理记录').click()
      assert.equal(await owner.panel.locator('li').count(),3)
      await owner.panel.screenshot({path:'.local/manual.png'})
      const admin=await submit('reader3')
      await run(admin,'hold','stopped',()=>cancelByOperator(db,admin))
      const user=await participant(browser,site,'reader4',receipt.id,errors)
      const web=await user.submit()
      await run(web,'hold','stopped',async()=>{
        await user.wait('生成中')
        await user.panel.getByRole('button',{name:'取消阅读版'}).click()
      })
      await user.wait('已取消')
      assert.equal(attempts.filter(x=>x.interrupted).length,2)
      assert.deepEqual(counts(db),[5,1,1])
      const states=async(s,expected)=>{
        for(const [i,handle] of ['member','reader1','reader2','reader3','reader4'].entries()) {
          const token=await login(s,handle)
          const r=await request(s,token,'readings')
          assert.equal(r.status,200)
          assert.equal(r.body.length,1)
          const row=r.body[0]
          assert.equal(row.state,expected[i])
          assert.equal(row.id,[single,wrong,held,admin,web][i])
          assert.equal(Boolean(row.receipt),row.state==='complete')
          scenarios.push({handle,id:row.id,state:row.state,history:row.history,receipt:row.receipt})
        }
      }
      const expected=['complete','invalid','manual','cancelled','cancelled']
      await states(site,expected)
      await owner.page.close()
      await user.page.close()
      await site.close()
      site=null
      site=await startTeam(path,engine,{tenant:'north',encode,assets:await assets('north')})
      await states(site,expected)
      assert.deepEqual(scenarios.slice(0,5),scenarios.slice(5))
      const again=await participant(browser,site,'reader4',receipt.id,errors)
      await again.wait('已取消')
      const reopened=await participant(browser,site,'reader2',receipt.id,errors)
      await reopened.wait('待人工接管')
      releaseHeld(site.db,held)
      await run(held,'ok','complete')
      await reopened.panel.getByRole('button',{name:'刷新任务'}).click()
      await reopened.wait('已完成')
      await reopened.panel.getByText('处理记录').click()
      await reopened.panel.getByText(/人工恢复/).waitFor()
      await states(site,['complete','invalid','complete','cancelled','cancelled'])
      const final=counts(site.db)
      assert.deepEqual(final,[5,2,2])
      assert.equal(site.db.prepare('SELECT count(*) n FROM reading_queue').get().n,0)
      const distribution=[single,wrong,held,admin,web].map(id=>attempts.filter(a=>a.id===id).length)
      assert.deepEqual(distribution,[2,1,4,1,1])
      assert.equal(calls.length,2)
      assert.deepEqual(errors,[])
      const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
      // 在原有取消、接管、重启等断言全部通过后，再单独测试一次真实写锁竞争。
      const other=new DatabaseSync(path)
      const refresh=async()=>{
        const response=reopened.page.waitForResponse(r=>r.url()===site.origin+'/api/readings'&&r.request().method()==='GET')
        await reopened.panel.getByRole('button',{name:'刷新任务'}).click()
        return (await response).status()
      }
      let blocked
      try {
        other.exec('BEGIN IMMEDIATE')
        blocked=await refresh()
        assert.equal(blocked,503)
        await reopened.panel.getByRole('alert').filter({hasText:'任务失败，请检查本机服务与依据'}).waitFor()
        assert.equal(await reopened.panel.locator('article').count(),0)
      } finally {
        if(other.isTransaction) other.exec('ROLLBACK')
        other.close()
      }
      const recovered=await refresh()
      assert.equal(recovered,200)
      await reopened.wait('已完成')
      const original=scenarios.find(r=>r.id===held&&r.state==='complete')
      assert.ok(original)
      assert.equal(original.id,held)
      assert.ok(original.receipt)
      await reopened.panel.getByText('打开阅读版').click()
      await reopened.panel.getByText('成功回执 '+original.receipt,{exact:true}).waitFor()
      assert.deepEqual(counts(site.db),final)
      assert.deepEqual(errors,[])
      const lock={blocked,recovered,unchanged:original.receipt,final}
      console.log('REFRESH PASS',blocked,recovered,final.join(','))
      const proof={attempts,distribution,scenarios,final,lock}
      writeFileSync('.local/recovery.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,proof},null,2))
      console.log('RECOVERY PASS',distribution.join(','),final.join(','),calls.length)
    } finally {await browser.close()}
  } finally {
    try {await site?.close()} finally {await encoder.close()}
  }
})
