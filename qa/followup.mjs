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
import { DatabaseSync } from 'node:sqlite'
import { recipients } from '../src/approval.ts'
import { request,login } from '../lessons/069/archive.mjs'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/followup-')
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
    site=await startTeam(file,engine,{tenant:'north',encode,assets:await assets('north'),
      ticketFaults:{drop:true,unavailable:true}})
    const {db,ticketCalls}=site
    const a=await login(site,'author'),b=await login(site,'member')
    const post=async(token,path,body)=>{
      const result=await request(site,token,path,body)
      assert.equal(result.status,201,path)
      return result.body
    }
    const {id}=await post(a,'tasks',{project:'PAY',documents:['KEEP']})
    const {digest}=await post(a,'tasks/'+id+'/v4',{note:'只在隔离接收端练习创建工单。'})
    const path='flows/'+id
    const base={version:4,digest}
    await post(a,path,{...base,id:'submit',action:'submit'})
    await post(b,path,{...base,id:'approve',action:'approve',confirm:true,recipients})
    const route=path+'/followup'
    const browser=await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true})
    try {
      const author=await client(browser,site,'author',errors,id)
      const reviewer=await client(browser,site,'member',errors,id)
      site.codes.clear()
      const read=async()=>{
        const state=await request(site,a,route)
        assert.equal(state.status,200)
        return state.body
      }
      async function approve() {
        await reviewer.click('刷新工单')
        await reviewer.click('批准上述工单参数')
        await reviewer.panel.getByText(/操作已批准/).waitFor()
        await author.click('刷新工单')
        await author.panel.getByText(/操作已批准/).waitFor()
        return read()
      }
      await author.click('申请创建工单')
      await author.panel.getByText(/等待操作审批/).waitFor()
      const original=await approve()
      const submit={...base,action:'create',operation:original.order.operation,
        approval:original.approval,confirm:true,title:original.title,target:'PAY-QA'}
      const conflict=await request(site,a,route,submit)
      assert.equal(conflict.status,409)
      assert.deepEqual(ticketCalls,[])
      await author.panel.getByLabel('测试目标').selectOption('PAY-QA')
      assert.equal(await author.panel.getByRole('button',{name:'确认创建测试工单'}).count(),0)
      await author.click('重新申请审批')
      await author.panel.getByText(/等待操作审批/).waitFor()
      const changed=await read()
      assert.notEqual(changed.order.operation,original.order.operation)
      assert.equal(changed.order.approver,null)
      const current=await approve()
      assert.equal(current.order.target,'PAY-QA')
      assert.deepEqual(ticketCalls,[])
      await author.click('确认创建测试工单')
      await author.panel.getByText(/待人工核实/).waitFor()
      const pending=await read()
      assert.equal(pending.order.state,'manual')
      assert.equal(pending.order.receipt,null)
      assert.deepEqual(ticketCalls.map(c=>c.status),['committed-without-response',503])
      const repeat=await request(site,a,route,{...submit,operation:current.order.operation})
      assert.ok(repeat.status===200||repeat.status===201)
      assert.equal(repeat.body.order.state,'manual')
      assert.equal(ticketCalls.length,2)
      const receiver=new DatabaseSync(file+'.tickets.sqlite',{readOnly:true})
      try {
        const count=()=>receiver.prepare('SELECT count(*) n FROM followups').get().n
        assert.equal(count(),1)
        await author.click('只查原操作号')
        await author.panel.getByText(/已查到工单/).waitFor()
        await reviewer.page.reload()
        await reviewer.panel.getByText(/已查到工单/).waitFor()
        const done=await read()
        const row=receiver.prepare('SELECT * FROM followups').get()
        for(const field of Object.keys(row)) assert.equal(row[field],done.order[field])
        assert.equal(count(),1)
        assert.equal(done.order.state,'done')
        await reviewer.panel.getByText('测试回执 '+row.receipt).waitFor()
        assert.deepEqual(ticketCalls.map(c=>c.method),['POST','GET','GET'])
        assert.ok(ticketCalls.every(c=>c.operation===done.order.operation))
        assert.equal(db.prepare('SELECT count(*) n FROM deliveries').get().n,0)
        assert.equal(calls.length,2)
        assert.deepEqual(errors,[])
        await author.panel.screenshot({path:'.local/followup.png'})
        const proof={original:original.order,conflict:conflict.status,changed:changed.order,pending:pending.order,
          repeated:repeat.body.order.state,done:done.order,ticketCalls,receiver:row,total:count()}
        const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
        writeFileSync('.local/followup.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,proof},null,2))
        console.log('FOLLOWUP PASS',conflict.status,pending.order.state,done.order.state,
          ticketCalls.map(c=>c.method).join(','),count(),calls.length)
      } finally {receiver.close()}
    } finally {await browser.close()}
  } finally {
    try {await site?.close()} finally {await encoder.close()}
  }
})

async function client(browser,site,handle,errors,id) {
  const {codes,origin}=site
  const page=await browser.newPage({viewport:{width:1100,height:900}})
  page.setDefaultTimeout(60000)
  page.on('pageerror',e=>errors.push(e.name))
  await page.route('**/*',r=>{
    if(r.request().url().startsWith(origin+'/')) return r.continue()
    errors.push('unexpected origin')
    return r.abort()
  })
  await page.goto(origin+'/#flow/'+id)
  await page.getByLabel('本地账号').fill(handle)
  await page.getByLabel('临时口令').fill(codes.get(handle))
  const logged=page.waitForResponse(r=>r.url().endsWith('/login'))
  await page.getByRole('button',{name:'登录工作台'}).click()
  const {token,user}=await (await logged).json()
  const panel=page.locator('.followup')
  await panel.waitFor()
  const click=name=>panel.getByRole('button',{name,exact:true}).click()
  return {page,panel,click,token,user}
}
