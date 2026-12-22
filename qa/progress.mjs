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
const path=join(mkdtempSync('.local/progress-'),'desk.sqlite')
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[]
  const late=Promise.withResolvers()
  const site=await workspace(path,{mode:'qwen',invoke:async(messages,options)=>{
    const start=performance.now()
    const result=await complete(messages,options)
    calls.push({messages,result,ms:Math.round(performance.now()-start)})
    // 最后一轮使用真实回答，测试只控制应用收到它的时刻。
    if(calls.length===6) await late.promise
    return result
  }})
  try {
    const browser=await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true})
    try {
      const client=async()=>{
        const page=await browser.newPage({viewport:{width:1280,height:960}})
        page.setDefaultTimeout(100000)
        await page.goto(site.origin)
        const login=page.waitForResponse(r=>r.url().endsWith('/api/login'))
        await page.getByRole('button',{name:/作者/}).click()
        const {token}=await (await login).json()
        await page.getByRole('checkbox',{name:'retention.md'}).check()
        return {page,token}
      }
      const start=async page=>{
        const reply=page.waitForResponse(r=>r.url().endsWith('/api/jobs'))
        await page.getByRole('button',{name:/生成周报私稿/}).click()
        return (await (await reply).json()).id
      }
      const {page,token}=await client()
      const cursors=[]
      page.on('request',r=>{
        if(r.url().endsWith('/events')) cursors.push({path:r.url().slice(site.origin.length),after:r.headers()['last-event-id']})
      })
      const req=async(path,auth=token,body)=>fetch(site.origin+'/api/'+path,{
        method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
        headers:{Origin:site.origin,'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+auth}:{})}
      })
      const one=await start(page)
      await page.locator('[data-seq="2"]').waitFor()
      await page.getByRole('button',{name:'断开进度'}).click()
      const resume=page.getByRole('button',{name:'重新连接'})
      await resume.waitFor()
      const cursor=await page.locator('[data-seq]').count()
      assert.ok(cursor>=2 && cursor<6)
      const other=await (await req('login',null,{handle:'author'})).json()
      assert.equal((await req('jobs/'+one+'/events',other.token)).status,404)
      assert.equal((await req('jobs/'+one+'/cancel',other.token,{})).status,404)
      await resume.click()
      await page.getByText('私稿已保存',{exact:true}).waitFor()
      const seen=await page.locator('[data-seq]').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.seq)))
      assert.deepEqual(seen,[1,2,3,4,5,6])
      assert.deepEqual(cursors.map(r=>r.after),['0',String(cursor)])
      assert.ok(cursors.every(r=>r.path==='/api/jobs/'+one+'/events'))
      assert.equal((await (await req('jobs/'+one+'/cancel',token,{})).json()).state,'ready')
      await page.screenshot({path:'.local/events.png',fullPage:true})
      const another=await client()
      const two=await start(another.page)
      await another.page.locator('[data-seq="2"]').waitFor()
      await another.page.close()
      await Promise.allSettled(site.pending)
      const closed=await (await req('tasks/'+two,another.token)).json()
      assert.equal(closed.state,'ready')
      assert.equal(closed.draft.count,12)

      const three=await start(page)
      await page.locator('[data-seq="4"]').waitFor()
      await page.getByRole('button',{name:'取消任务'}).click()
      await page.getByText('已取消，未保存私稿').waitFor()
      late.resolve()
      await Promise.allSettled(site.pending)
      assert.equal(calls.length,6)
      const cancelled=await (await req('tasks/'+three)).json()
      assert.equal(cancelled.state,'cancelled')
      assert.equal(cancelled.draft,undefined)
      const history=[one,two,three].map(id=>site.db.prepare(
        'SELECT seq,step FROM task_events WHERE task=? ORDER BY seq').all(id))
      assert.deepEqual(history[0].map(r=>r.step),['registered','tickets','retrieval','writing','verify','ready'])
      assert.deepEqual(history[1],history[0])
      assert.deepEqual(history[2].map(r=>r.step),['registered','tickets','retrieval','writing','cancelled'])
      const saved=site.db.prepare('SELECT task FROM drafts ORDER BY task').all().map(r=>r.task)
      assert.deepEqual(saved,[one,two].sort())
      const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
      writeFileSync('.local/progress.json',JSON.stringify({card,build,readyMs,window,templateHash,peak,
        edge:browser.version(),cursors,seen,history,saved,cancelled,calls},null,2))
      console.log('PROGRESS PASS',cursor,seen.length,closed.state,cancelled.state,saved.length,calls.length)
    } finally {late.resolve(); await browser.close()}
  } finally {late.resolve();await site.close()}
})
