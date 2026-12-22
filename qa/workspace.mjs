import assert from 'node:assert/strict'
import { mkdirSync,mkdtempSync,writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright-core'
import { withModel } from '../scripts/session.ts'
import { selectModel,build } from '../scripts/local.ts'
import { peakBytes } from '../scripts/peak.ts'
import { complete } from '../src/model.ts'
import { properties } from '../src/tokenizer.ts'
import { workspace } from '../workbench/workspace.mjs'
import { fingerprint } from '../src/vector.ts'

mkdirSync('.local',{recursive:true})
const card=selectModel()
const folder=mkdtempSync('.local/browser-')
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[]
  const site=await workspace(join(folder,'desk.sqlite'),{mode:'qwen',invoke:async(messages,options)=>{
    const start=performance.now()
    const result=await complete(messages,options)
    calls.push({messages,result,ms:Math.round(performance.now()-start)})
    return result
  }})
  try {
    const browser=await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true})
    try {
      const page=await browser.newPage({viewport:{width:1350,height:930}})
      const errors=[],requests=[]
      page.on('pageerror',e=>errors.push(e.message))
      page.on('request',r=>requests.push(r.url()))
      const button=name=>page.getByRole('button',{name,exact:true})
      const box=name=>page.getByRole('checkbox',{name,exact:true})
      const shot=name=>page.screenshot({path:'.local/workspace-'+name+'.png',fullPage:true})
      const widths=[320,375,768,1024,1350]
      const layout=async()=>{
        for(const width of widths) {
          await page.setViewportSize({width,height:930})
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'overflow '+width)
        }
      }
      try {
        await page.goto(site.origin)
        const author=page.getByRole('button',{name:/作者/})
        await author.waitFor()
        await page.keyboard.press('Tab')
        assert.ok(await author.evaluate(button=>document.activeElement===button))
        await page.keyboard.press('Enter')
        await box('minutes.pdf').waitFor()
        await shot('home')
        await layout()
        assert.ok(await box('scan.pdf').isDisabled())
        const input=page.locator('input[type=file]')
        await input.setInputFiles({name:'bad.md',mimeType:'text/markdown',buffer:Buffer.from([0xc3,0x28])})
        await box('bad.md').waitFor()
        assert.ok(await box('bad.md').isDisabled())
        await input.setInputFiles('lessons/048/release.md')
        await box('release.md').waitFor()
        await box('release.md').check()
        await button('生成周报私稿 · 已选 1 份').click()
        await page.getByText('私稿已保存',{exact:true}).waitFor({timeout:120000})
        const draft=page.locator('article')
        const paper=await draft.innerText()
        assert.match(paper,/首次完成12项。/)
        assert.match(paper,/JH82/)
        assert.match(paper,/延期原因未核实/)
        assert.doesNotMatch(paper,/MIN:|九十天|测试组|checklist|HIDDEN/)
        const sent=JSON.stringify(calls.map(c=>c.messages))
        assert.match(sent,/JH82/)
        assert.doesNotMatch(sent,/MIN:|九十天|测试组|checklist|QZ491|HIDDEN|账户和联系方式/)
        const saved=JSON.parse(site.db.prepare('SELECT body FROM drafts').get().body)
        assert.equal(saved.citations.length,1)
        const [cite]=saved.citations
        assert.equal(cite.file,'release.md')
        assert.deepEqual(saved.sources,['D@1','NOW@1','T17-E1@1',cite.id+'@1'])
        const count=site.db.prepare('SELECT count(*) AS n FROM embeddings e JOIN chunks c ON e.key=c.key WHERE c.id=? AND e.model=?')
          .get(cite.id,fingerprint).n
        assert.ok(count>0)
        await layout()
        await shot('ready')
        await button('release.md · 第 1 页').click()
        await page.getByRole('dialog').getByText(/JH82/).waitFor()
        await page.keyboard.press('Escape')
        await page.reload()
        await box('release.md').waitFor()
        assert.ok(await box('bad.md').isDisabled())
        assert.equal(await box('release.md').isChecked(),false)
        await page.locator('.draft').first().click()
        await draft.waitFor()
        assert.equal(await draft.innerText(),paper)
        await page.setViewportSize({width:375,height:812})
        await shot('mobile')
        await button('总数优先').click()
        await button('确认').click()
        await page.getByText('当前为总数优先 · 已保存').waitFor()
        await page.reload()
        await page.getByText('当前为总数优先 · 已保存').waitFor()
        await button('遗忘偏好').click()
        await button('确认').click()
        await page.getByText('当前为总数优先 · 默认').waitFor()
        await box('release.md').check()
        await page.getByLabel('当前项目').selectOption('OPS')
        await page.getByText('OPS 项目').waitFor()
        assert.doesNotMatch(await page.locator('body').innerText(),/JH82|release.md|12项/)
        await page.getByLabel('当前项目').selectOption('PAY')
        await box('release.md').waitFor()
        assert.equal(await box('release.md').isChecked(),false)
        await button('退出').click()
        await page.getByRole('button',{name:/同组成员/}).click()
        await box('minutes.pdf').waitFor()
        assert.equal(await box('release.md').count(),0)
        assert.equal(await page.locator('.draft').count(),0)
        assert.ok(requests.every(r=>r.startsWith(site.origin+'/')))
        assert.deepEqual(errors,[])
        const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
        const record={card,build,window,templateHash,readyMs,peak,edge:browser.version(),widths,
          calls,saved,count,fingerprint,requests:requests.length}
        writeFileSync('.local/browser.json',JSON.stringify(record,null,2))
        console.log('WORKSPACE PASS',record.edge,count,calls.length,requests.length)
      } catch(error) {
        await shot('failure')
        console.error(errors,await page.locator('body').innerText())
        throw error
      }
    } finally { await browser.close() }
  } finally { await site.close() }
})
