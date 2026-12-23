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
import { bucket,digest,review,rollout } from '../src/rollout.ts'
import { dev,messages,options } from '../lessons/087/score.ts'
import registry from '../lessons/095/registry.json' with {type:'json'}
import { request } from '../lessons/069/archive.mjs'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/rollout-')
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[],errors=[]
  const control=rollout({model:card.sha256,template:templateHash,window})
  const wire=[]
  const engine={mode:'qwen',invoke:async(input,opts)=>{
    const start=performance.now()
    const result=await complete(input,opts,60000,async(url,init)=>{
      const body=JSON.parse(init.body)
      const row=control.history().requests[wire.length]
      const spec=row.version==='pay-b'?registry.candidate:registry.stable
      assert.equal(body.model,'qwen-local')
      assert.equal(body.temperature,spec.temperature)
      assert.equal(body.seed,spec.seed)
      assert.equal(body.cache_prompt,false)
      assert.equal(digest(JSON.stringify(body.messages)),row.input)
      assert.equal(row.prompt,digest(spec.prefix))
      assert.equal(row.model,card.sha256)
      assert.equal(row.template,templateHash)
      assert.equal(body.messages[0].content.startsWith(registry.candidate.prefix),row.version==='pay-b')
      wire.push({index:wire.length,task:row.task,version:row.version,input:row.input,
        temperature:body.temperature,seed:body.seed,cachePrompt:body.cache_prompt,max:body.max_tokens,alias:body.model})
      return fetch(url,init)
    })
    assert.equal(result.usage.prompt_tokens_details?.cached_tokens,0)
    calls.push({messages:input,result,ms:Math.round(performance.now()-start)})
    return result
  }}
  const encoder=await openEncoder()
  let site
  try {
    const {encode}=encoder
    site=await startTeam(join(dir,'north.sqlite'),engine,{tenant:'north',encode,
      assets:await assets('north'),rollout:control})
    assert.throws(()=>control.open({...registry,template:'wrong'}),/加载失败/)
    assert.throws(()=>control.expand([]),/不允许/)
    assert.equal(wire.length,0)
    control.restore()
    control.open(registry)
    const pairs=[]
    for(const id of registry.high) {
      const item=dev.find(row=>row.id===id)
      assert.ok(item?.high&&!item.missing)
      const pair={id}
      for(const group of ['a','b']) {
        // 为每条公开开发样本选两个不同任务编号，让配对查询各走一次 A、B。
        const task=Array.from({length:100},(_,i)=>id+'-'+i)
          .find(key=>(bucket(key)<registry.percent)===(group==='b'))
        const demand={kind:'chat',scope:'sample',policy:'adaptive',tokens:2048,attempts:2}
        const run=control.route(task,demand,()=>{}, {send:engine.invoke})
        const result=await run.invoke(messages(item),options)
        assert.equal(run.logs.at(-1).status,'complete')
        assert.equal(wire.at(-1).version,'pay-'+group)
        const raw=JSON.parse(result.content)
        assert.deepEqual(Object.keys(raw),['risk'])
        assert.ok(['高','普'].includes(raw.risk))
        pair[group]=raw.risk==='高'
      }
      pairs.push(pair)
    }
    const actual=review(pairs)
    // 防止把测试故障写入原始配对结果。以下是单独编造的故障输入。
    const injected=registry.high.map((id,i)=>({id,a:true,b:i>0}))
    const stop=control.expand(injected)
    assert.deepEqual(stop,{stableMissed:0,missed:1,pass:false})
    assert.equal(control.history().mode,'blocked')
    assert.throws(()=>control.expand(pairs),/不允许/)
    control.restore()
    const browser=await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true})
    try {
      const {page,token,click,panel}=await client(browser,site,'author',errors)
      site.codes.clear()
      await page.getByRole('checkbox',{name:'retention.md'}).check()
      const job=page.waitForResponse(r=>r.url().endsWith('/api/jobs'))
      await page.getByRole('button',{name:/生成周报私稿/}).click()
      const {id:manual}=await (await job).json()
      await page.locator('.timeline').waitFor()
      assert.equal(wire.length,10)
      await click('确认订阅')
      const replay=page.waitForResponse(r=>r.url().endsWith('/subscription/replay'))
      await click('演练一次触发')
      assert.equal((await replay).status(),201)
      await Promise.all([...site.pending])
      await click('刷新订阅')
      await panel.getByText('个人提醒 · 请核对私稿').waitFor()
      const {task:auto}=site.db.prepare("SELECT task FROM friday_jobs WHERE state='ready'").get()
      assert.notEqual(auto,manual)
      const recovered=[]
      for(const id of [manual,auto]) {
        const draft=(await request(site,token,'tasks/'+id)).body.draft
        assert.equal(draft.count,12)
        assert.ok(draft.markdown.includes('PAY-103'))
        const attempts=(await request(site,token,'tasks/'+id+'/trace')).body.attempts
        assert.equal(attempts.length,2)
        assert.ok(attempts.every(row=>row.status==='complete'&&row.kind==='weekly'))
        const sent=wire.filter(row=>row.task===id)
        assert.deepEqual(sent.map(row=>row.version),['pay-a','pay-a'])
        const offset=id===manual?8:10
        assert.deepEqual(sent.map(row=>row.index),[offset,offset+1])
        recovered.push({task:id,path:id===manual?'page':'friday',count:draft.count,attempts})
      }
      assert.deepEqual(wire.slice(8,10).map(row=>row.input),wire.slice(10).map(row=>row.input))
      assert.equal(calls.length,12)
      assert.equal(control.history().requests.length,12)
      assert.deepEqual(errors,[])
      const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
      const proof={pairs,actual,injected,stop,...control.history(),wire,recovered,
        originals:calls.map(c=>c.result.content)}
      writeFileSync('.local/rollout.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,proof},null,2))
      console.log('ROLLOUT PASS',pairs.length,stop.missed,recovered.length,calls.length)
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
  const {token,user}=await (await logged).json()
  const panel=page.locator('.friday')
  await panel.waitFor()
  const click=name=>panel.getByRole('button',{name,exact:true}).click()
  return {page,panel,click,token,user}
}
