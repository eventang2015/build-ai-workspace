import { confirmReview } from './pair.mjs'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { mkdirSync, mkdtempSync, readFileSync,writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { withModel } from '../scripts/session.ts'
import { selectModel,build } from '../scripts/local.ts'
import { peakBytes } from '../scripts/peak.ts'
import { properties } from '../src/tokenizer.ts'
import { readParagraphs } from '../workbench/word.mjs'
import { recipients } from '../src/sharing.ts'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/accept-')
const database=join(dir,'product.sqlite')
const read=path=>JSON.parse(readFileSync(path,'utf8'))
const errors=[],blocked=[]
const guard=createServer((_req,res)=>{blocked.push('http');res.writeHead(403);res.end()})
guard.on('connect',(req,socket)=>{
  blocked.push(req.url==='offline.invalid:443'?'probe':'https')
  socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
})
guard.listen(0,'127.0.0.1')
await once(guard,'listening')
const proxy='http://127.0.0.1:'+guard.address().port
const env={...process.env,HTTP_PROXY:proxy,HTTPS_PROXY:proxy,ALL_PROXY:proxy,
  NO_PROXY:'localhost,127.0.0.1',NODE_USE_ENV_PROXY:'1'}

async function instance(phase,work) {
  const file=join(dir,phase+'.json')
  const child=fork(new URL('./instance.mjs',import.meta.url),[database,file],{
    env,execArgv:['--use-env-proxy'],windowsHide:true
  })
  const exit=once(child,'exit')
  try {
    const [{origin}]=await Promise.race([once(child,'message'),exit.then(()=>{throw Error('工作台启动失败')})])
    const health=await fetch(origin+'/api/health')
    assert.deepEqual(await health.json(),{status:'ok',storage:'sqlite'})
    await work(origin)
  } finally {
    if(child.connected) child.send('close')
    const [code]=await exit
    assert.equal(code,0)
  }
  return read(file)
}

async function client(browser,origin,user,href='') {
  const page=await browser.newPage({viewport:{width:1310,height:940}})
  page.setDefaultTimeout(120000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>{
    if(route.request().url().startsWith(origin+'/')) return route.continue()
    errors.push('出现非工作台请求')
    return route.abort()
  })
  await page.goto(origin+'/'+href)
  const button=name=>page.getByRole('button',{name,exact:typeof name==='string'})
  if(!['林','陈','访客'].includes(user)) await page.locator('summary').click()
  const response=page.waitForResponse(r=>r.url().endsWith('/api/login'))
  await button(new RegExp('^'+user)).click()
  const {token}=await (await response).json()
  const api=async(path,status=200)=>{
    const result=await fetch(origin+'/api/'+path,{headers:{Authorization:'Bearer '+token}})
    assert.equal(result.status,status)
    return result.json()
  }
  return {page,button,api}
}

const card=selectModel()
try {
  await withModel(card,async(readyMs,pid)=>{
    const {window,template}=await properties()
    const templateHash=createHash('sha256').update(template).digest('hex')
    const browser=await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true})
    try {
      let link,task,privateId,sharedId,digest,paper,docSize,restricted
      const first=await instance('first',async origin=>{
        const {page,button,api}=await client(browser,origin,'林')
        const box=name=>page.getByRole('checkbox',{name,exact:true})
        const file=page.locator('input[type=file]')
        const choose=page.getByRole('checkbox',{name:/下一份上传原文/})
        const confirm=()=>button('确认').click()
        await button('总数优先').click()
        assert.equal((await api('projects/PAY')).preference.first,'risk')
        await confirm()
        await page.getByText('当前为总数优先 · 已保存').waitFor()
        await page.reload()
        await page.getByText('当前为总数优先 · 已保存').waitFor()
        await file.setInputFiles('lessons/052/private.md')
        await box('private.md').check()
        const generate=async()=>{
          await button(/生成周报私稿/).click()
          await page.getByText('私稿已保存',{exact:true}).waitFor()
          await button('冻结五段私稿').click()
          await button('核对接收人').click()
        }
        await generate()
        await page.getByText(/缺少必需依据/).waitFor()
        const home=await api('projects/PAY')
        privateId=home.files.find(f=>f.file==='private.md').id
        restricted=home.drafts[0].id
        assert.match(await page.locator('.edition').innerText(),/ZX29/)
        await button('遗忘偏好').click()
        await confirm()
        await page.getByText('当前为总数优先 · 默认').waitFor()
        await box('private.md').uncheck()
        await choose.check()
        await file.setInputFiles('lessons/052/shared.md')
        await box('shared.md').check()
        assert.equal(await choose.isChecked(),false)
        await generate()
        await button('shared.md · 第 1 页').click()
        await page.getByRole('dialog').getByText(/RV84/).waitFor()
        await page.keyboard.press('Escape')
        const current=await api('projects/PAY')
        task=current.drafts[0].id
        sharedId=current.files.find(f=>f.file==='shared.md').id
        digest=(await api('tasks/'+task+'/v4')).digest
        const panel=page.locator('.edition')
        paper=await panel.locator('h2,h3,p').allTextContents()
        const body=paper.join('\n')
        assert.match(body,/RV84/)
        assert.doesNotMatch(body,/ZX29/)
        assert.match(body,/本周首次完成12项/)
        assert.match(body,/PAY-103 阻塞/)
        assert.match(body,/延期原因未核实/)
        const download=page.waitForEvent('download')
        await button('导出 Word').click()
        const doc=join(dir,'result.docx')
        await (await download).saveAs(doc)
        const bytes=readFileSync(doc)
        assert.deepEqual(await readParagraphs(bytes),paper)
        docSize=bytes.length
        await page.getByText(/等待复核/).waitFor()
        await confirmReview(browser,page,4)
        await button('确认向六人交付').click()
        link=await page.locator('.share a').getAttribute('href')
        assert.match(link,/^#receive\/[0-9a-f-]{36}$/)
        await page.screenshot({path:'.local/acceptance.png',fullPage:true})
        await page.close()
      })
      const second=await instance('restarted',async origin=>{
        const {page,button,api}=await client(browser,origin,'林')
        await page.locator('.draft').first().click()
        await page.locator('.edition').waitFor()
        assert.deepEqual(await page.locator('.edition h2,.edition h3,.edition p').allTextContents(),paper)
        await button('核对接收人').click()
        assert.equal(await page.locator('.share a').getAttribute('href'),link)
        await page.locator('.draft').last().click()
        await page.locator('.edition').getByText(/ZX29/).waitFor()
        await button('核对接收人').click()
        await page.getByText(/缺少必需依据/).waitFor()
        assert.equal((await api('tasks/'+restricted+'/v4/audience')).action,'stop')
        await page.close()
        for(const user of [...recipients,'访客']) {
          const reader=await client(browser,origin,user,link)
          try {
            await reader.api('tasks/'+restricted,404)
            await reader.api('projects/PAY/files/'+privateId,403)
            if(user==='访客') {
              await reader.page.getByText('无访问权',{exact:true}).waitFor()
              await reader.api('deliveries/'+link.slice(9),403)
              assert.doesNotMatch(await reader.page.locator('body').innerText(),/ZX29|RV84|12项/)
            } else {
              const received=reader.page.getByRole('region',{name:'收到的周报'})
              await received.waitFor()
              assert.deepEqual(await received.locator('h2,h3,p').allTextContents(),paper)
              assert.equal((await reader.api('deliveries/'+link.slice(9))).digest,digest)
              assert.match(JSON.stringify(await reader.api('projects/PAY/files/'+sharedId)),/RV84/)
            }
          } finally { await reader.page.close() }
        }
      })
      assert.notEqual(first.pid,second.pid)
      assert.equal(first.calls.length,4)
      assert.equal(second.calls.length,0)
      const initial=JSON.stringify(first.calls[1].messages)
      assert.match(initial,/ZX29/)
      assert.match(initial,/顺序偏好/)
      assert.match(initial,/total/)
      const next=JSON.stringify(first.calls.slice(2).map(c=>c.messages))
      assert.doesNotMatch(next,/顺序偏好|ZX29/)
      assert.match(next,/RV84/)
      assert.deepEqual(first.receipts,second.receipts)
      assert.equal(first.receipts.length,1)
      assert.equal(first.receipts[0].task,task)
      assert.equal(first.receipts[0].version,4)
      assert.equal(first.receipts[0].digest,digest)
      assert.equal(first.receipts[0].id,link.slice(9))
      assert.deepEqual(first.inbox,second.inbox)
      assert.deepEqual(first.inbox.map(r=>r.user).sort(),[...recipients].sort())
      assert.equal(first.vectors.length,2)
      assert.ok(first.vectors.every(v=>v.n>0))
      assert.deepEqual(first.vectors,second.vectors)
      assert.deepEqual(errors,[])
      assert.deepEqual(blocked,['probe','probe'])
      const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
      const record={card,build,readyMs,window,templateHash,peak,edge:browser.version(),
        first,second,link,docSize,paper,blocked,errors}
      writeFileSync('.local/product.json',JSON.stringify(record,null,2))
      console.log('PRODUCT PASS',first.calls.length,first.receipts.length,first.inbox.length,
        first.pid,second.pid,docSize,blocked.length)
    } finally { await browser.close() }
  })
} finally { guard.close() }
