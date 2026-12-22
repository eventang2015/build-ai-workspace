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
import { diagnose,locate } from '../lessons/083/faults.mjs'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/trace-')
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
    const route='tasks/'+sample.task+'/trace'
    const browser=await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true})
    try {
      const author=await client(browser,site,'author',errors)
      const privateValues=[a,b,...site.codes.values()]
      site.codes.clear()
      const failures=await diagnose(site,sample,encode,engine)
      const timeline=await request(site,a,route)
      assert.equal(timeline.status,200)
      const {rows,task,partial}=timeline.body
      assert.equal(task,sample.task)
      assert.equal(partial,false)
      assert.equal(new Set(rows.map(r=>r.traceId)).size,1)
      const groups=locate(rows)
      assert.deepEqual(groups,['retrieval','generation'])
      const by=name=>rows.filter(r=>r.name===name)
      for(const name of ['draft','waiting','run','list','detail','retrieve','verify','approve'])
        assert.equal(by(name).length,1,name)
      assert.equal(by('model').length,2)
      assert.equal(by('handoffModel').length,2)
      assert.ok(rows.every(r=>r.version&&!r.failed&&r.end>=r.start))
      assert.ok(by('run')[0].start>=by('waiting')[0].end-2)
      assert.equal(by('retrieve')[0].value,1)
      assert.equal(by('verify')[0].value,1)
      assert.deepEqual(locate(rows.filter(r=>r.name!=='handoffModel')),['incomplete','incomplete'])
      const text=JSON.stringify(timeline.body)
      for(const value of [...privateValues,...calls.flatMap(c=>c.messages.map(m=>m.content)),receipt.digest])
        if(value&&text.includes(value)) throw Error('导出包含未授权字段')
      assert.ok(!/PAY-|测试组|脱敏|ZX29|QZ491|Bearer|messages|content/.test(text))
      for(const row of rows) assert.deepEqual(Object.keys(row).sort(),
        ['end','failed','ms','name','parent','spanId','start','traceId','value','version'])
      assert.equal((await request(site,b,route)).status,404)
      await author.locator('button.draft').first().click()
      const panel=author.locator('.timeline')
      await panel.getByRole('button',{name:'查询处理记录'}).click()
      await panel.getByText('追踪号 '+rows[0].traceId).waitFor()
      assert.equal(await panel.locator('ol:not(.routes) li').count(),rows.length)
      assert.equal(timeline.body.attempts.length,2)
      assert.equal(await panel.locator('ol.routes li').count(),timeline.body.attempts.length)
      await panel.screenshot({path:'.local/timeline.png'})
      assert.equal(calls.length,4)
      assert.deepEqual(errors,[])
      const proof={timeline:timeline.body,groups,failures}
      const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
      writeFileSync('.local/trace.json',text+'\n')
      writeFileSync('.local/tracing.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,proof},null,2))
      console.log('TRACE PASS',groups.join(','),by('model').length,by('approve').length,rows.length,calls.length)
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
