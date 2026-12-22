import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { selectModel } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { openEncoder } from '../encoder/runtime.mjs'
import { openVectors } from '../src/vector.ts'
import { serveDesk } from '../src/web.ts'
import { indexedTasks, locate, search } from '../src/indexed.ts'
import { revoke } from '../src/revisions.ts'
import { enrich } from '../src/retrieval.ts'
import { runTask } from '../src/workspace.ts'

const browser = await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true})
try {
  const engine = await openEncoder()
  // 所有写进程退出后复制演练库，撤权只影响本次验收。
  const tmp = mkdtempSync('.local/qa-')
  const path = tmp+'/pay-index.sqlite'
  copyFileSync('.local/pay-index.sqlite',path)
  const db = openVectors(path)
  try {
    const {encode} = engine
    const before = await search(db,encode)
    const old = before.keys.find(k=>k.startsWith('MIN:2:'))
    assert.ok(old && locate(db,old)?.text.includes('12月26日'),'请先完成更正')
    const addition = await search(db,encode,'支付凭据要保存多久？')
    assert.ok(addition.keys.some(k=>k.startsWith('NEW:1:')),'请先加入留存规则')
    const reports = []
    await withModel(selectModel(),async readyMs=>{
      const site = await serveDesk(indexedTasks(db,encode,r=>reports.push(r)))
      try {
        const page = await browser.newPage()
        const errors = []
        page.on('pageerror',e=>errors.push(e.message))
        page.on('request',r=>{if (!r.url().startsWith(site.origin+'/')) errors.push('非本站请求')})
        await page.goto(site.origin)
        await page.locator('#list button').first().waitFor()
        for (const removed of [false,true]) {
          if (removed) {
            const writer = openVectors(path)
            try {revoke(writer,'MIN')} finally {writer.close()}
            assert.equal(locate(db,old),undefined)
            const base = await runTask({kind:'draft',sample:'pay'})
            const stale = await enrich(db,base.markdown,before.keys)
            assert.doesNotMatch(JSON.stringify(stale.messages)+stale.markdown,/26日|验证组|\[M1\]/)
            reports.push(stale)
            const refund = await search(db,encode,'退款记录必须附什么？')
            assert.ok(refund.keys.includes('REQ:2:1:line:59:91'))
          }
          await page.locator('#make').click()
          await page.locator('#draft').getByText(removed?/责任：未核实/:/出处：amended/).waitFor({timeout:120000})
          const draft = await page.locator('#draft').innerText()
          const report = reports.at(-1)
          assert.match(draft,/完成数：2\n阻塞编号：PAY-103/)
          if (removed) {
            assert.doesNotMatch(draft+JSON.stringify(report.messages),/26日|验证组|\[M1\]|amended/)
            assert.match(draft,/交样责任：未核实 · 期限：未核实/)
          } else {
            assert.match(draft,/验证组 · 期限：12月26日前 \[M1\]/)
            assert.ok(draft.includes(locate(db,old).label) && draft.includes(locate(db,old).text))
            assert.ok(JSON.stringify(report.messages).includes('验证组须在12月26日前'))
          }
          for (const width of [320,375,768,1024,1350]) {
            await page.setViewportSize({width,height:860})
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'overflow '+width)
          }
          await page.screenshot({path:'.local/approved-'+removed+'.png',fullPage:true})
        }
        await page.locator('#disconnect').check()
        await page.locator('#make').click()
        await page.locator('#feedback').getByText(/MCP/).waitFor()
        assert.equal(await page.locator('#draft').textContent(),'')
        assert.deepEqual(errors,[])
        assert.equal(reports.length,3)
        writeFileSync('.local/indexed.json',JSON.stringify({readyMs,before,addition,reports},null,2))
        console.log('INDEX PASS',browser.version(),readyMs,reports.map(r=>[r.ms,r.errors,r.raw]))
      } finally {await site.close()}
    })
  } finally { db.close(); await engine.close(); rmSync(tmp,{recursive:true}) }
} finally {await browser.close()}
