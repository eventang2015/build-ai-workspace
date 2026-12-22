import { organizations } from '../workbench/workspace.mjs'
import { tenants } from '../workbench/identity.mjs'
import { openTeam,login,sessionDigest } from '../src/team.ts'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdirSync,mkdtempSync,writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { selectModel,build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { peakBytes } from '../scripts/peak.ts'
import { complete } from '../src/model.ts'
import { properties } from '../src/tokenizer.ts'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/tenants-')
const files={north:join(dir,'north.sqlite'),south:join(dir,'south.sqlite')}
const before=openTeam(files.north)
const old=login(before,{handle:'author'}).token
before.close()
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[],checks=[],errors=[]
  const model={mode:'qwen',invoke:async(messages,options)=>{
    const start=performance.now()
    const result=await complete(messages,options)
    calls.push({messages,result,ms:Math.round(performance.now()-start)})
    return result
  }}
  const group=await organizations(files,model)
  try {
    const browser=await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true})
    try {
      const {north,south}=group.sites
      async function verify(site,token,path,body,status,label) {
        const reply=await fetch(site.origin+'/api/'+path,{
          method:body?'POST':'GET',headers:{Origin:site.origin,'Content-Type':'application/json',
            ...(token?{Authorization:'Bearer '+token}:{}),'Idempotency-Key':'identity-test'},
          body:body?JSON.stringify(body):undefined})
        assert.equal(reply.status,status,label)
        const data=await reply.json()
        if(status>=400) assert.doesNotMatch(JSON.stringify(data),/首次完成|PAY-103|临时口令值/)
        checks.push({label,status})
        return data
      }
      const home='projects/PAY'
      await verify(north,old,home,null,401,'旧教学会话')
      await verify(north,null,'login',{handle:'author'},401,'旧身份按钮')
      await verify(north,null,'login',{handle:'author',password:south.codes.get('author')},401,'另一企业的口令')
      await verify(north,null,'login',{handle:'author',password:north.codes.get('author'),user:'陈'},401,'增加主体字段')
      async function author(tenant) {
        const site=group.sites[tenant]
        const page=await browser.newPage({viewport:{width:1090,height:830}})
        page.setDefaultTimeout(90000)
        page.on('pageerror',e=>errors.push(e.name))
        await page.route('**/*',r=>{
          if(r.request().url().startsWith(site.origin+'/')) return r.continue()
          errors.push('unexpected origin')
          return r.abort()
        })
        await page.goto(site.origin)
        await page.getByRole('heading',{name:tenants[tenant]+' · 周报工作台'}).waitFor()
        if(tenant==='north') await page.locator('main.login').screenshot({path:'.local/login.png'})
        await page.getByLabel('本地账号').fill('author')
        await page.getByLabel('临时口令').fill(site.codes.get('author'))
        const response=page.waitForResponse(r=>r.url().endsWith('/login'))
        await page.getByRole('button',{name:'登录工作台'}).click()
        const {token,user,tenant:actual}=await (await response).json()
        assert.equal(user,'林')
        assert.equal(actual,tenant)
        await page.getByRole('checkbox',{name:'retention.md'}).check()
        await page.getByRole('button',{name:/生成周报私稿/}).click()
        await page.getByRole('button',{name:'冻结五段私稿'}).click()
        await page.getByRole('link',{name:'审核流程'}).click()
        await page.getByText('尚未提交 · v4').waitFor()
        const task=new URL(page.url()).hash.slice(6)
        const path='tasks/'+task+'/v4'
        await verify(site,token,path,null,200,tenant+' 本人周报')
        return {page,token,task,path}
      }
      const a=await author('north'),b=await author('south')
      assert.notEqual(a.task,b.task)
      await verify(north,b.token,a.path,null,401,'南风会话请求北辰')
      await verify(south,a.token,b.path,null,401,'北辰会话请求南风')
      await verify(north,a.token,b.path,null,404,'北辰按南风编号取稿')
      await verify(south,b.token,a.path,null,404,'南风按北辰编号取稿')
      await verify(north,a.token,'tasks',{user:'陈',project:'PAY',documents:['KEEP']},400,'任务请求更换主体')
      assert.equal(south.db.prepare("DELETE FROM memberships WHERE project='PAY' AND user='林'").run().changes,1)
      await verify(south,b.token,b.path,null,403,'退出项目后重读')
      await verify(north,a.token,a.path,null,200,'另一企业同名成员不受影响')
      assert.equal(north.db.prepare('UPDATE sessions SET expires=0 WHERE digest=?').run(sessionDigest(a.token)).changes,1)
      await verify(north,a.token,a.path,null,401,'会话到期')
      await a.page.getByRole('button',{name:'刷新状态'}).click()
      await a.page.getByRole('button',{name:'登录工作台'}).waitFor()
      await a.page.getByRole('alert').filter({hasText:/会话已失效/}).waitFor()
      await a.page.getByLabel('本地账号').fill('author')
      await a.page.getByLabel('临时口令').fill(north.codes.get('author'))
      await a.page.getByRole('button',{name:'登录工作台'}).click()
      await a.page.getByText('尚未提交 · v4').waitFor()
      assert.equal(calls.length,4)
      assert.deepEqual(errors,[])
      const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
      const data={card,build,window,templateHash,readyMs,peak,edge:browser.version(),checks,calls}
      writeFileSync('.local/identity.json',JSON.stringify(data,null,2))
      console.log('IDENTITY PASS',checks.length,calls.length,'north south')
    } finally {await browser.close()}
  } finally {await group.close()}
})
