import { confirmReview } from './pair.mjs'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright-core'
import { selectModel,build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { peakBytes } from '../scripts/peak.ts'
import { complete } from '../src/model.ts'
import { properties } from '../src/tokenizer.ts'
import { workspace } from '../workbench/workspace.mjs'

mkdirSync('.local',{recursive:true})
const path=join(mkdtempSync('.local/wording-'),'desk.sqlite')
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[]
  const site=await workspace(path,{mode:'qwen',invoke:async(messages,options)=>{
    const start=performance.now()
    const result=await complete(messages,options)
    calls.push({messages,result,ms:Math.round(performance.now()-start)})
    return result
  }})
  try {
    const browser=await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true})
    try {
      const page=await browser.newPage({viewport:{width:1300,height:960}})
      page.setDefaultTimeout(120000)
      const button=name=>page.getByRole('button',{name})
      const response=(suffix)=>page.waitForResponse(r=>r.url().endsWith(suffix))
      await page.goto(site.origin)
      const login=response('/api/login')
      await button(/作者/).click()
      const {token}=await (await login).json()
      await page.getByRole('checkbox',{name:'retention.md'}).check()
      await button(/生成周报私稿/).click()
      await page.getByText('冻结前添加人工意见').click()
      const risk='请在晨会先复查延期事项。'
      const plan='请在交接时另留五分钟讨论。'
      await page.getByLabel('风险补充').fill(risk)
      await page.getByLabel('计划补充').fill(plan)
      const frozen=response('/v4')
      await button('冻结五段私稿').click()
      const before=await (await frozen).json()
      await button('核对接收人').click()
      await page.getByText(/等待复核/).waitFor()
      await confirmReview(browser,page,4)
      await button('确认向六人交付').click()
      const href=await page.locator('.share a').getAttribute('href')
      const reader=await browser.newPage()
      await reader.goto(site.origin+'/'+href)
      await reader.getByRole('button',{name:/同组成员/}).click()
      const received=reader.getByRole('region',{name:'收到的周报'})
      const original=await received.innerText()
      assert.ok(original.includes(risk)&&original.includes(plan))
      const suggestion=response('/wording')
      await button('润色来源说明').click()
      const trial=await (await suggestion).json()
      assert.deepEqual(trial.changed,['sources'],JSON.stringify({trial,raw:calls.at(-1)?.result}))
      assert.equal(site.db.prepare('SELECT count(*) n FROM editions').get().n,1)
      await page.locator('.wording').screenshot({path:'.local/suggest.png'})
      const accepted=response('/accept')
      await button('确认另存为 v5').click()
      const revised=await (await accepted).json()
      await page.getByRole('region',{name:'修订后私稿'}).waitFor()
      assert.equal(revised.item.version,5)
      assert.notEqual(before.digest,revised.digest)
      assert.equal(trial.suggested,revised.item.note)
      assert.notEqual(revised.item.note,before.item.note)
      assert.deepEqual(revised.item,{...before.item,version:5,note:trial.suggested})
      assert.deepEqual(before.view.blocks.slice(0,4),revised.view.blocks.slice(0,4))
      assert.deepEqual(before.view.references,revised.view.references)
      assert.equal(calls.length,3)
      const last=calls.at(-1)
      assert.equal(last.messages[1].content,before.item.note)
      for(const text of [risk,plan,'九十天','PAY-103','T17','首次完成','C51'])
        assert.ok(!JSON.stringify(last.messages).includes(text))
      const members=site.db.prepare('SELECT d.version,i.user FROM inbox i JOIN deliveries d ON d.id=i.delivery').all()
      assert.equal(members.length,6)
      assert.ok(members.every(m=>m.version===4))
      const retry=await fetch(site.origin+'/api/tasks/'+before.item.task+'/accept',{
        method:'POST',headers:{Origin:site.origin,Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({confirm:true,id:trial.id})
      })
      assert.equal(retry.status,409)
      await reader.reload()
      assert.equal(await received.innerText(),original)
      await page.reload()
      await page.locator('.draft').first().click()
      await button('读取最新版本').click()
      await page.getByRole('region',{name:'修订后私稿'}).getByText(trial.suggested,{exact:true}).waitFor()
      // 先核实 v5 没有继承 v4 的收件记录，再主动发起第二轮复核。
      await button('核对接收人').click()
      await page.getByText(/等待复核/).waitFor()
      assert.equal(await button('确认向六人交付').count(),0)
      await confirmReview(browser,page,5)
      await button('确认向六人交付').click()
      const second=await page.locator('.share a').getAttribute('href')
      assert.notEqual(href,second)
      const receipts=site.db.prepare(`SELECT d.version,d.digest,a.actor,a.id AS approval
        FROM deliveries d JOIN delivery_approval r ON r.delivery=d.id
        JOIN approvals a ON a.id=r.approval ORDER BY d.version`).all()
      assert.deepEqual(receipts.map(r=>[r.version,r.digest,r.actor]),[
        [4,before.digest,'陈'],[5,revised.digest,'陈']
      ])
      assert.notEqual(receipts[0].approval,receipts[1].approval)
      assert.equal(site.db.prepare('SELECT count(*) n FROM inbox').get().n,12)
      await reader.reload()
      assert.equal(await received.innerText(),original)
      await reader.goto(site.origin+'/'+second)
      await received.getByText(trial.suggested,{exact:true}).waitFor()
      console.log('REAPPROVAL PASS 4 5 12')
      const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
      const measured={card,build,window,templateHash,readyMs,peak,edge:browser.version(),before,revised,calls,members,receipts}
      writeFileSync('.local/wording.json',JSON.stringify(measured,null,2))
      console.log('WORDING PASS',before.item.version,revised.item.version,members.length,calls.length,retry.status)
    } finally {await browser.close()}
  } finally { await site.close() }
})
