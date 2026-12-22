import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { selectModel } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { serveDesk } from '../src/web.ts'
import { runTask,parseTask } from '../src/workspace.ts'
const browser = await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true})
try {
 await withModel(selectModel(),async readyMs=>{
  const desk = await serveDesk()
  try {
   const start = performance.now()
   const page = await browser.newPage({viewport:{width:1350,height:874}})
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   const requests=[]
   page.on('request',r=>requests.push(r.url()))
   await page.goto(desk.origin)
   const shot= async name=> page.screenshot({path:'.local/desk-'+name+'.png',fullPage:true})
   await page.getByText('PAY-103',{exact:true}).first().waitFor()
   await shot('empty')
   await page.getByText('PAY-103',{exact:true}).first().click()
   await page.locator('#evidence').getByText(/脱敏回调样本/).waitFor()
   await page.locator('#make').click()
   await page.locator('#draft').getByText(/阻塞编号：PAY-103/).waitFor({timeout:120000})
   assert.ok(await page.locator('#copy').isEnabled())
   const paper = await page.locator('#draft').innerText()
   const cli = await runTask(parseTask({kind:'draft',sample:'pay'}))
   assert.equal(paper.trim(),cli.markdown)
   await shot('pay')
   await page.locator('#disconnect').check()
   await page.locator('#make').click()
   await page.locator('#feedback').getByText(/MCP/).waitFor()
   assert.equal(await page.locator('#draft').textContent(),'')
   assert.ok(await page.locator('#copy').isDisabled())
   await shot('failure')
   await page.locator('#disconnect').uncheck()
   await page.locator('#sample').selectOption('clear')
   await page.locator('#make').click()
   await page.locator('#draft').getByText(/阻塞编号：无/).waitFor({timeout:120000})
   await page.setViewportSize({width:375,height:812})
   await shot('mobile')
   assert.ok(!((await page.locator('#draft').innerText()).includes('PAY-103')))
   for (const width of [320,375,768,1024,1350]){
     await page.setViewportSize({width,height:800})
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'overflow '+width)
   }
   assert.ok(requests.every(url=>url.startsWith(desk.origin+'/')))
   assert.deepEqual(errors,[])
   console.log('UI PASS',browser.version(),readyMs,Math.round(performance.now()-start),requests.length,paper)
  } finally {await desk.close()}
 })
} finally {await browser.close()}
