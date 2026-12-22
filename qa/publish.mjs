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
import { request,createBatch } from '../lessons/069/archive.mjs'
import { compare,probe } from '../lessons/081/compare.mjs'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/publication-')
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
    const file=join(dir,'north.sqlite')
    site=await startTeam(file,engine,{tenant:'north',encode,assets:await assets('north')})
    const sample=await createBatch(site,encode)
    const {a,b,receipt}=sample
    const route='deliveries/'+receipt.id+'/publication'
    const read=async()=>{
      const r=await request(site,a,route)
      assert.equal(r.status,200)
      return r.body.publication
    }
    const action={digest:receipt.digest,confirm:true,action:'publish'}
    assert.equal((await request(site,b,route,action)).status,403)
    assert.equal((await request(site,a,route,{...action,digest:'x'})).status,403)
    assert.equal((await request(site,a,route,{...action,mode:'saga'})).status,400)
    const rows=await compare(site,sample)
    assert.equal(await read(),null)
    const browser=await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true})
    try {
      const author=await client(browser,site,'author',errors)
      const reviewer=await client(browser,site,'member',errors)
      site.codes.clear()
      await author.locator('button.draft').first().click()
      await author.getByRole('button',{name:'核对接收人'}).click()
      const panel=author.locator('.publication')
      const click=name=>panel.getByRole('button',{name,exact:true}).click()
      await click('查询发布记录')
      await click('确认发布受控链接')
      await panel.getByText(/已发布/).waitFor()
      const issued=await read()
      const link=await panel.locator('a').getAttribute('href')
      assert.equal(link,'#published/'+issued.id)
      const repeat=await request(site,a,route,action)
      assert.equal(repeat.status,201)
      assert.deepEqual(repeat.body,issued)
      assert.deepEqual(issued.grant.steps,['try','confirm'])
      assert.deepEqual(issued.notice.steps,['direct'])
      await reviewer.goto(site.origin+'/'+link)
      await reviewer.getByRole('region',{name:'收到的周报'}).getByText(/PAY-103/).first().waitFor()
      const before=await probe(site,sample,issued.id,true)
      await panel.getByRole('checkbox').check()
      await click('撤回链接与收件')
      await panel.getByText(/已撤回/).waitFor()
      const stopped=await read()
      assert.equal(stopped.grant.revision,2)
      assert.equal(stopped.notice.revision,2)
      assert.equal(stopped.notice.receipt,issued.notice.receipt)
      assert.ok(stopped.notice.correction&&stopped.notice.correction!==issued.notice.receipt)
      assert.deepEqual((await request(site,a,route,{...action,action:'withdraw'})).body,stopped)
      assert.equal((await request(site,a,route,action)).status,403)
      await reviewer.reload()
      await reviewer.getByText('无访问权',{exact:true}).waitFor()
      await click('查询发布记录')
      await panel.getByText('更正回执 '+stopped.notice.correction).waitFor()
      const after=await probe(site,sample,issued.id,false)
      const inbox=(await request(site,b,'deliveries/'+receipt.id)).status
      assert.equal(inbox,403)
      assert.deepEqual((await request(site,b,'deliveries')).body,[])
      assert.equal(site.db.prepare('SELECT count(*) n FROM delivery_outbox WHERE revision=2').get().n,1)
      assert.equal(calls.length,2)
      assert.deepEqual(errors,[])
      await panel.screenshot({path:'.local/publish.png'})
      const proof={rows,issued,before,stopped,after,inbox}
      const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
      writeFileSync('.local/publish.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,proof},null,2))
      console.log('PUBLISH PASS',rows.length,rows.map(row=>row.early).join(''),
        rows.map(row=>row.operations).join(','),before.read,after.read,inbox,calls.length)
    } finally {await browser.close()}
  } finally {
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
  assert.equal((await logged).status(),201)
  await page.getByRole('button',{name:'退出',exact:true}).waitFor()
  return page
}
