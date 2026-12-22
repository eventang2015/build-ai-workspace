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
import { resolveOrder } from '../src/preferences.ts'
import { request } from '../lessons/069/archive.mjs'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/subscription-')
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
  const release=Promise.withResolvers()
  let site
  try {
    const {encode}=encoder
    site=await startTeam(join(dir,'north.sqlite'),engine,{tenant:'north',encode,assets:await assets('north'),
      afterQueued:()=>release.promise})
    const {db}=site
    const browser=await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true})
    try {
      const author=await client(browser,site,'author',errors)
      const member=await client(browser,site,'member',errors)
      site.codes.clear()
      const before=resolveOrder(db,{user:'林',project:'PAY'})
      assert.equal(before.first,'risk')
      await author.click('确认订阅')
      await member.panel.getByLabel('订阅时区').selectOption('UTC')
      await member.panel.getByLabel('触发条件').selectOption('issue')
      await member.click('确认订阅')
      await author.panel.getByLabel('仅本次总数优先').check()
      for(const p of [author,member]) {
        await p.click('演练一次触发')
        await p.panel.getByText(/排队中/).waitFor()
        await p.click('演练一次触发')
      }
      const queue=()=>db.prepare('SELECT user,period,state,task FROM friday_jobs ORDER BY rowid').all()
      const queued=queue()
      assert.deepEqual(queued.map(r=>r.state),['queued','queued'])
      const events=db.prepare('SELECT user,event,payload FROM friday_events ORDER BY rowid').all()
      assert.equal(events.length,2)
      assert.equal(calls.length,0)
      await member.click('退订')
      await member.panel.getByRole('button',{name:'确认订阅'}).waitFor()
      release.resolve()
      await Promise.all([...site.pending])
      await member.click('刷新订阅')
      await member.panel.getByText(/已停止/).waitFor()
      await author.click('刷新订阅')
      await author.panel.getByText('个人提醒 · 请核对私稿').waitFor()
      const ready=queue()
      assert.deepEqual(ready.map(r=>r.state),['ready','stopped'])
      assert.equal(ready[1].task,null)
      const task=ready[0].task
      await author.click('打开任务 '+task)
      await author.page.locator('.paper pre').waitFor()
      const own=await request(site,author.token,'tasks/'+task)
      assert.equal(own.status,200)
      assert.equal(await author.page.locator('.paper pre').textContent(),own.body.draft.markdown.split('\n').slice(1).join('\n'))
      const denied=await request(site,member.token,'tasks/'+task)
      assert.equal(denied.status,404)
      assert.doesNotMatch(JSON.stringify(denied.body),/PAY-103|私稿|12项/)
      const pref=own.body.draft.preference
      assert.deepEqual(pref,{first:'total',from:'本次'})
      const after=resolveOrder(db,{user:'林',project:'PAY'})
      assert.deepEqual(before,after)
      await author.click('演练一次触发')
      await Promise.all([...site.pending])
      const reminders=db.prepare('SELECT user FROM private_reminders').all().map(r=>r.user)
      assert.deepEqual(reminders,['林'])
      assert.equal(await member.panel.getByText(/请核对私稿/).count(),0)
      const counts=['friday_events','friday_jobs','drafts','reminder_outbox','private_reminders','approvals','deliveries']
        .map(table=>db.prepare('SELECT count(*) n FROM '+table).get().n)
      assert.deepEqual(counts,[2,2,1,1,1,0,0])
      assert.equal(calls.length,2)
      const traced=await request(site,author.token,'tasks/'+task+'/trace')
      assert.equal(traced.status,200)
      const {rows,attempts}=traced.body
      assert.equal(attempts.length,2)
      assert.ok(attempts.every((r,i)=>r.kind==='weekly'&&r.status==='complete'&&r.policy==='adaptive'&&
        r.input===calls[i].result.usage.prompt_tokens&&r.output===calls[i].result.usage.completion_tokens))
      assert.equal((await request(site,member.token,'tasks/'+task+'/trace')).status,404)
      const routing={task,traceId:rows[0].traceId,attempts}
      assert.deepEqual(errors,[])
      await author.panel.screenshot({path:'.local/friday.png'})
      const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
      const proof={routing,events,queued,ready,counts,reminders,before,pref,after,other:denied.status}
      writeFileSync('.local/subscription.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,proof},null,2))
      console.log('SUBSCRIPTION PASS',counts.join(','),denied.status,calls.length)
    } finally {await browser.close()}
  } finally {
    release.resolve()
    try {await site?.close()} finally {await encoder.close()}
  }
})

async function client(browser,site,handle,errors) {
  const {codes,origin}=site
  const page=await browser.newPage({viewport:{width:1100,height:900}})
  page.setDefaultTimeout(60000)
  page.on('pageerror',e=>errors.push(e.name))
  await page.route('**/*',r=>{
    if(r.request().url().startsWith(origin+'/')) return r.continue()
    errors.push('unexpected origin')
    return r.abort()
  })
  await page.goto(origin+'/')
  await page.getByLabel('本地账号').fill(handle)
  await page.getByLabel('临时口令').fill(codes.get(handle))
  const logged=page.waitForResponse(r=>r.url().endsWith('/login'))
  await page.getByRole('button',{name:'登录工作台'}).click()
  const {token,user}=await (await logged).json()
  const panel=page.locator('.friday')
  await panel.waitFor()
  const click=name=>panel.getByRole('button',{name,exact:true}).click()
  return {page,panel,click,token,user}
}
