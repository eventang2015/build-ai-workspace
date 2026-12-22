import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright-core'
import { selectModel,build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { peakBytes } from '../scripts/peak.ts'
import { complete } from '../src/model.ts'
import { properties } from '../src/tokenizer.ts'
import { workspace } from '../workbench/workspace.mjs'

import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { readParagraphs,exportWord } from '../workbench/word.mjs'
import { ReportDenied } from '../src/errors.ts'
import { permission } from '../src/snapshot.ts'

const requireWorkbench=createRequire(new URL('../workbench/package.json',import.meta.url))
async function render(browser,bytes,paragraphs) {
  const {outputFiles}=await requireWorkbench('esbuild').build({
    stdin:{contents:"import {renderAsync} from 'docx-preview'; window.render=renderAsync",
      resolveDir:fileURLToPath(new URL('../workbench/',import.meta.url))},
    bundle:true,write:false
  })
  const page=await browser.newPage({viewport:{width:990,height:1270}})
  try {
    await page.route('**/*',route=>route.abort())
    await page.setContent('<html lang="zh"><body><div id="doc"></div></body></html>')
    await page.addScriptTag({content:outputFiles[0].text})
    await page.evaluate(data=>window.render(Uint8Array.from(data),document.getElementById('doc')),Array.from(bytes))
    const lines=await page.locator('article p').allTextContents()
    assert.deepEqual(lines,paragraphs)
    await page.screenshot({path:'.local/word.png',fullPage:true})
    return await page.locator('section.docx').count()
  } finally { await page.close() }
}

mkdirSync('.local',{recursive:true})
const path=join(mkdtempSync('.local/word-'),'desk.sqlite')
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
      const page=await browser.newPage({viewport:{width:1350,height:980}})
      page.setDefaultTimeout(120000)
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      const button=name=>page.getByRole('button',{name,exact:true})
      await page.goto(site.origin)
      const login=page.waitForResponse(r=>r.url().endsWith('/api/login'))
      await page.getByRole('button',{name:/作者/}).click()
      const {token}=await (await login).json()
      await page.locator('input[type=file]').setInputFiles('lessons/048/release.md')
      await page.getByRole('checkbox',{name:'release.md'}).check()
      await page.getByRole('button',{name:/生成周报私稿/}).click()
      const note='按周报口径复核。摘录保留 <JH82> & 原文。'
      await page.getByLabel('来源说明').fill(note)
      const frozen=page.waitForResponse(r=>r.url().endsWith('/v4'))
      await button('冻结五段私稿').click()
      const {item,digest,view}=await (await frozen).json()
      const task=item.task
      const route='/api/tasks/'+task+'/v4'
      const req=(suffix='',body)=>fetch(site.origin+route+suffix,{
        headers:{Origin:site.origin,Authorization:'Bearer '+token,'Content-Type':'application/json'},
        method:body?'POST':'GET',body:body?JSON.stringify(body):undefined
      })
      assert.equal((await req('',{note:'替换'})).status,400)
      assert.equal((await (await req()).json()).digest,digest)
      await page.reload()
      await page.locator('.draft').first().click()
      const panel=page.getByRole('region',{name:'冻结版本'})
      await panel.waitFor()
      const expected=await panel.locator('h2,h3,p').allTextContents()
      assert.deepEqual(await panel.locator('.block h3').allTextContents(),['摘要','风险','已完成','下周计划','来源说明'])
      assert.ok(expected.includes(note))
      assert.equal(await panel.locator('.ref').count(),5)
      assert.equal(view.blocks.length,5)
      assert.equal(digest,createHash('sha256').update(JSON.stringify(item)).digest('hex'))
      await panel.screenshot({path:'.local/frozen.png'})
      for(const width of [320,768,1350]) {
        await page.setViewportSize({width,height:980})
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth))
      }
      const file=page.waitForEvent('download')
      await button('导出 Word').click()
      await (await file).saveAs('.local/PAY-v4.docx')
      const bytes=readFileSync('.local/PAY-v4.docx')
      const paragraphs=await readParagraphs(bytes)
      assert.deepEqual(paragraphs,expected)
      const body=paragraphs.join('\n')
      for(const marker of ['首次完成12项','PAY-103 阻塞','延期原因未核实','JH82','T12/E12','release.md','C51'])
        assert.ok(body.includes(marker),marker)
      const pages=await render(browser,bytes,paragraphs)
      assert.ok(pages>0)
      assert.equal(calls.length,2)
      const delayed=exportWord(site.db,token,task,4)
      site.db.exec('DELETE FROM export_rights')
      await assert.rejects(delayed,ReportDenied)
      assert.equal((await req()).status,200)
      const blocked=await req('/word')
      assert.equal(blocked.status,403)
      assert.equal(blocked.headers.get('Content-Disposition'),null)
      assert.ok(blocked.headers.get('Content-Type').includes('application/json'))
      permission(site.db,{project:'PAY',user:'林'},'D',1,false)
      assert.equal((await req()).status,403)
      assert.deepEqual(errors,[])
      const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
      const record={card,build,readyMs,window,templateHash,peak,edge:browser.version(),calls,
        item,digest,view,paragraphs,pages,bytes:bytes.length}
      writeFileSync('.local/word.json',JSON.stringify(record,null,2))
      console.log('WORD PASS',paragraphs.length,pages,bytes.length,blocked.status,calls.length)
    } finally { await browser.close() }
  } finally { await site.close() }
})
