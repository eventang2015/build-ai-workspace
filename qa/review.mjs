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
const path=join(mkdtempSync('.local/review-'),'desk.sqlite')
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
      await button(/作者/).click()
      await page.getByRole('checkbox',{name:'retention.md'}).check()
      await button(/生成周报私稿/).click()
      const freeze=response('/v4')
      await button('冻结五段私稿').click()
      const before=await (await freeze).json()
      await page.getByRole('link',{name:'评论与转交 v4'}).click()
      const blocks=['summary','risk','completed','plan','sources']
      const notes=['请确认截止时点','延期原因必须保留未核实','逐项检查事件编号','跟进计划不是承诺','请精简说明']
      for(const [i,k] of blocks.entries()) {
        await page.getByLabel('评论区块').selectOption(k)
        await page.getByLabel('评论内容').fill(notes[i])
        await button('添加评论').click()
        await page.locator('.comment').nth(i).waitFor()
      }
      const second=page.locator('.comment').nth(1)
      const link=await second.locator('a').getAttribute('href')
      await page.getByLabel('复核人').selectOption('访客')
      const denied=response('/assign')
      await second.getByRole('button').click()
      assert.equal((await denied).status(),403)
      assert.equal(site.db.prepare('SELECT count(*) n FROM assignments').get().n,0)
      await page.getByLabel('复核人').selectOption('陈')
      await second.getByRole('button').click()
      await page.getByText('已交给陈复核').waitFor()
      const reviewer=await browser.newPage({viewport:{width:1140,height:850}})
      reviewer.setDefaultTimeout(120000)
      await reviewer.goto(site.origin)
      await reviewer.getByRole('button',{name:/同组成员/}).click()
      await reviewer.getByRole('link',{name:'待办'}).click()
      await reviewer.getByRole('link',{name:/v4 · 风险/}).click()
      assert.equal(new URL(reviewer.url()).hash,link)
      const marked=reviewer.locator('.comment[data-focused="true"]')
      await marked.getByText(notes[1]).waitFor()
      await marked.locator('a[aria-current="location"]:focus').waitFor()
      assert.ok(await marked.evaluate(e=>e.getBoundingClientRect().top>=0&&e.getBoundingClientRect().bottom<=innerHeight))
      const original=await reviewer.locator('.edition').innerText()
      assert.equal(await page.locator('.edition').innerText(),original)
      const ownerText='本期周报参考工单、本期事件和所选资料。'
      const otherText='依据本期事件及工单，结合所选资料。'
      await page.getByLabel('修改说明').fill(ownerText)
      await reviewer.getByLabel('修改说明').fill(otherText)
      await button('提交修订').click()
      await page.getByText(/已另存 v5/).waitFor()
      const reply=reviewer.waitForResponse(r=>r.url().endsWith('/edit'))
      await reviewer.getByRole('button',{name:'提交修订'}).click()
      const conflict=await reply
      assert.equal(conflict.status(),409)
      const details=await conflict.json()
      assert.deepEqual(details.changed,['sources'])
      assert.equal(details.version,5)
      assert.ok(!JSON.stringify(details).includes(ownerText))
      await reviewer.getByText(/变化区块/).waitFor()
      assert.equal(await reviewer.getByLabel('修改说明').inputValue(),otherText)
      await reviewer.getByRole('alert').scrollIntoViewIfNeeded()
      await reviewer.screenshot({path:'.local/conflict.png'})
      await reviewer.setViewportSize({width:375,height:812})
      assert.ok(await reviewer.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth))
      await reviewer.reload()
      assert.equal(await reviewer.locator('.edition').innerText(),original)
      await marked.getByText(notes[1]).waitFor()
      const outsider=await browser.newPage()
      await outsider.goto(site.origin+'/'+link)
      await outsider.getByRole('button',{name:/访客/}).click()
      await outsider.getByText('无访问权',{exact:true}).waitFor()
      assert.doesNotMatch(await outsider.locator('body').innerText(),/延期|九十天|12项/)
      const {db}=site
      const rows=db.prepare('SELECT block,version,body FROM comments ORDER BY rowid').all()
      assert.deepEqual(rows.map(c=>c.block),blocks)
      assert.deepEqual(rows.map(c=>c.body),notes)
      assert.ok(rows.every(c=>c.version===4))
      const editions=db.prepare('SELECT payload FROM editions ORDER BY version').all().map(r=>JSON.parse(r.payload))
      assert.deepEqual(editions,[before.item,{...before.item,note:ownerText,version:5}])
      const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
      const measured={card,build,window,templateHash,readyMs,peak,edge:browser.version(),editions,rows,details,calls}
      writeFileSync('.local/review.json',JSON.stringify(measured,null,2))
      console.log('REVIEW PASS',rows.length,editions.length,details.changed[0],conflict.status(),calls.length)
    } finally {await browser.close()}
  } finally {await site.close()}
})
