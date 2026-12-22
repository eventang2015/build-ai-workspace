import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdirSync,mkdtempSync,readFileSync,writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { assets } from '../workbench/workspace.mjs'
import { startTeam } from '../workbench/team.mjs'
import { openEncoder } from '../encoder/runtime.mjs'
import { selectModel,build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { properties } from '../src/tokenizer.ts'
import { complete,endpoint } from '../src/model.ts'
import { peakBytes } from '../scripts/peak.ts'
import { chromium } from 'playwright-core'
import { request,login } from '../lessons/069/archive.mjs'
import { Conversations } from '../src/chat.ts'
import { gateway } from '../src/gateway.ts'

const args=process.argv.slice(2)
if(args.length&&(args.length!==1||args[0]!=='--uncached')) throw Error('只支持 --uncached')
const uncached=args.length===1
mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/gateway-')
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[],errors=[]
  const engine={mode:'qwen',invoke:async(messages,options)=>{
    const start=performance.now()
    const result=await complete(messages,options,60000,async(url,init)=>{
      assert.equal(url,endpoint)
      if(!uncached) return fetch(url,init)
      const body=JSON.parse(init.body)
      assert.deepEqual(body.messages,messages)
      return fetch(url,{...init,body:JSON.stringify({...body,cache_prompt:false})})
    })
    if(uncached) assert.equal(result.usage.prompt_tokens_details?.cached_tokens,0,'仍在复用提示')
    calls.push({messages,result,ms:Math.round(performance.now()-start)})
    return result
  }}
  const encoder=await openEncoder()
  const browser=await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true})
  const panels=[]
  try {
    for(const policy of uncached?['adaptive','fixed']:['fixed','adaptive']) {
      const {encode}=encoder
      const site=await startTeam(join(dir,policy+'.sqlite'),engine,
        {tenant:'north',encode,assets:await assets('north'),routing:policy})
      try {
        const {invoke,logs}=gateway({kind:'chat',scope:'sample',policy,tokens:2048,attempts:2},
          ()=>{}, {send:engine.invoke})
        const reply=await new Conversations().ask({user:'A',topic:'1'},'blocked',
          async messages=>(await invoke(messages,{})).content,{window})
        assert.equal(reply.delivery,'阻塞工单为 PAY-103')
        const a=await login(site,'author'),b=await login(site,'member')
        const page=await client(browser,site,'author',errors)
        site.codes.clear()
        await page.getByRole('checkbox',{name:'retention.md'}).check()
        const job=page.waitForResponse(r=>r.url().endsWith('/api/jobs'))
        await page.getByRole('button',{name:/生成周报私稿/}).click()
        const {id}=await (await job).json()
        const panel=page.locator('.timeline')
        await panel.waitFor()
        const draft=await request(site,a,'tasks/'+id)
        assert.equal(draft.body.draft.count,12)
        assert.ok(draft.body.draft.markdown.includes('PAY-103'))
        const post=async(token,path,body)=>{
          const answer=await request(site,token,path,body)
          assert.equal(answer.status,201,path)
          return answer.body
        }
        const {digest}=await post(a,'tasks/'+id+'/v4',{note:'核对周报与模型用量。'})
        const path='flows/'+id
        const base={version:4,digest}
        await post(a,path,{...base,id:'submit',action:'submit'})
        await post(b,path,{...base,id:'return',action:'return',reason:'核对测试组交付约定'})
        const plan=await post(a,path+'/plan',{...base,tokens:768,queries:2})
        assert.equal(plan.steps[0].tool,'ticket')
        const trace=(await request(site,a,'tasks/'+id+'/trace')).body
        const attempts=logs.concat(trace.attempts)
        assert.deepEqual(attempts.map(s=>s.kind),['chat','weekly','weekly','investigation'])
        assert.ok(attempts.every(s=>s.policy===policy&&s.status==='complete'&&s.input===s.measured))
        assert.deepEqual(attempts.map(s=>s.profile),policy==='fixed'?['full','full','full','full']:
          ['compact','compact','full','full'])
        assert.equal((await request(site,b,'tasks/'+id+'/trace')).status,404)
        await panel.getByRole('button',{name:'查询处理记录'}).click()
        await panel.getByText('模型配置与用量').waitFor()
        assert.equal(await panel.locator('ol.routes li').count(),3)
        if(!uncached&&policy==='adaptive') await panel.screenshot({path:'.local/gateway.png'})
        const quality={chatRaw:reply.raw.includes('PAY-103')&&!/PAY-10[12]/.test(reply.raw),
          chatDelivered:reply.delivery,weekly:draft.body.draft.checks.weekly,done:draft.body.draft.count,tool:plan.steps[0].tool}
        panels.push({policy,task:id,traceId:trace.rows[0].traceId,quality,attempts})
        await page.close()
      } finally {await site.close()}
    }
    // 先对照消息，确保报告版本和请求本身没有跟着配置改变。
    assert.equal(calls.length,8)
    for(let i=0;i<4;i++) assert.deepEqual(calls[i].messages,calls[i+4].messages)
    const faults=[]
    for(const type of uncached?[]:['unavailable','limited','restricted','budget']) {
      const {invoke,logs}=gateway({kind:'chat',scope:type==='restricted'?'restricted':'sample',
        policy:'adaptive',tokens:type==='budget'?2:2048,attempts:2},()=>{},
        {send:engine.invoke,simulate:p=>type==='budget'?undefined:
          type==='restricted'?'unavailable':p==='compact'?type:undefined})
      const before=calls.length
      if(type==='budget'||type==='restricted') {
        await assert.rejects(invoke(calls[0].messages,{}),type==='budget'?/额度不足/:/可用配置不足/)
        assert.equal(calls.length,before)
      } else {
        await invoke(calls[0].messages,{})
        assert.equal(calls.length,before+1)
        assert.deepEqual(logs.map(r=>r.status),[type,'complete'])
      }
      faults.push({type,logs,sent:calls.length-before})
    }
    assert.deepEqual(errors,[])
    const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
    const proof={panels,faults,uncached,cached:calls.map(c=>c.result.usage.prompt_tokens_details?.cached_tokens??null)}
    if(uncached) {
      const earlier=JSON.parse(readFileSync('.local/gateway.json','utf8'))
      assert.equal(earlier.card.sha256,card.sha256)
      assert.equal(earlier.templateHash,templateHash)
      for(let i=0;i<8;i++) assert.deepEqual(earlier.calls[(i+4)%8].messages,calls[i].messages)
    }
    writeFileSync(uncached?'.local/uncached.json':'.local/gateway.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,proof},null,2))
    if(uncached) console.log('UNCACHED PASS',panels.length,calls.length)
    else console.log('GATEWAY PASS',panels.length,faults.map(f=>f.sent).join(','),calls.length)
  } finally {
    try {await browser.close()} finally {await encoder.close()}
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
