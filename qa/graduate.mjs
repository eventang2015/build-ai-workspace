import assert from 'node:assert/strict'
import { basename,join } from 'node:path'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync,mkdtempSync,readFileSync,writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { selectModel,build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { properties } from '../src/tokenizer.ts'
import { peakBytes } from '../scripts/peak.ts'
import { chromium } from 'playwright-core'
import { readParagraphs } from '../workbench/word.mjs'
import { permission } from '../src/snapshot.ts'
import { differences } from '../src/wording.ts'
import { recipients } from '../src/approval.ts'
import { request,login } from '../lessons/069/archive.mjs'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/graduate-')
const calls=[],errors=[]
async function boot(action) {
  const worker=fork(new URL('./graduate-worker.mjs',import.meta.url),[basename(dir)],{windowsHide:true})
  const exit=once(worker,'exit')
  const data=await Promise.race([once(worker,'message').then(([msg])=>msg),exit.then(()=>null)])
  if(!data) throw Error('工作台未启动')
  const site={origin:data.origin,codes:new Map(data.codes)}
  const count=calls.length
  let db
  try {
    db=new DatabaseSync(join(dir,'north.sqlite'))
    db.exec('PRAGMA busy_timeout=5000')
    await action(site,db)
  } finally {
    db?.close()
    site.codes.clear()
    const result=once(worker,'message')
    if(worker.connected) worker.send('close')
    const finished=await Promise.race([result,exit.then(()=>null)])
    assert.deepEqual(await exit,[0,null])
    if(!finished) throw Error('缺少推理记录')
    calls.push(...finished[0].calls)
  }
  return calls.length-count
}
const click=(page,name)=>page.getByRole('button',{name,exact:true}).click()
const link=(page,name)=>page.getByRole('link',{name,exact:true}).click()
async function press(page,name,path,status=201) {
  const result=page.waitForResponse(r=>r.url().endsWith('/api/'+path))
  await click(page,name)
  const response=await result
  assert.equal(response.status(),status,path)
  return response.json()
}
async function reopen(page,version) {
  await page.locator('button.draft').click()
  await page.getByRole('region',{name:'冻结版本'}).waitFor()
  if(version===5) {
    await click(page,'读取最新版本')
    await page.getByRole('region',{name:'修订后私稿'}).waitFor()
  }
}
async function review(page,other,version) {
  const block=version===4?'risk':'completed'
  await link(page,'评论与转交 v'+version)
  await page.getByLabel('评论区块').selectOption(block)
  await page.getByLabel('评论内容').fill(version===4?'请核实风险与分工。':'请复算本期与上期差值。')
  await click(page,'添加评论')
  await click(page,'转交这条评论')
  await page.getByText('已交给陈复核').waitFor()
  await link(other,'待办')
  await other.getByRole('link',{name:new RegExp('^PAY 周报 v'+version+' · ')}).click()
  await other.getByRole('button',{name:'确认本版及六人名单'}).waitFor()
  const comment=new URL(other.url()).hash.split('/').at(-1)
  const result=await press(other,'确认本版及六人名单','comments/'+comment+'/approve')
  assert.equal(result.version,version)
  await link(page,'返回工作台')
  await reopen(page,version)
  return result.id
}
async function audience(site,receipt,after,closed=false) {
  const states=[]
  for(const handle of ['member','reader1','reader2','reader3','reader4','reader5','guest']) {
    const token=await login(site,handle)
    const r=await request(site,token,'deliveries/'+receipt.id)
    states.push(r.status)
    if(handle==='guest'||closed) assert.equal(r.status,403)
    else {
      assert.equal(r.status,200)
      assert.deepEqual(r.body,{id:receipt.id,digest:after.digest,view:after.view})
    }
    if(closed&&handle!=='guest') assert.deepEqual((await request(site,token,'deliveries')).body,[])
  }
  return states
}
async function word(page,after) {
  const download=page.waitForEvent('download')
  await click(page,'导出 v5 Word')
  const file=await download
  assert.equal(file.suggestedFilename(),'PAY-v5.docx')
  const bytes=readFileSync(await file.path())
  const {title,byline,blocks,references}=after.view
  const lines=[title,byline,...blocks.flatMap(b=>[b.title,...b.lines]),'引文清单',...references,
    '内容摘要 '+after.digest.slice(0,16)]
  const area=page.getByRole('region',{name:'修订后私稿'})
  assert.deepEqual(await area.locator('h2,h3,p').allTextContents(),lines)
  assert.deepEqual(await readParagraphs(bytes),lines)
  await area.screenshot({path:'.local/graduate.png'})
  return {bytes:bytes.length,paragraphs:lines.length,sha256:createHash('sha256').update(bytes).digest('hex')}
}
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

const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const browser=await chromium.launch({channel:'msedge',headless:true,chromiumSandbox:true})
  try {
    const proof={edge:browser.version()}
    let after,receipt,oldToken
    const body=digest=>({digest,confirm:true,recipients})
    proof.creation=await boot(async(site,db)=>{
      const author=await client(browser,site,'author',errors)
      const other=await client(browser,site,'member',errors)
      const a=oldToken=await login(site,'author')
      await author.getByRole('checkbox',{name:'minutes.pdf'}).check()
      await author.getByRole('button',{name:/生成周报私稿/}).click()
      await author.getByText('冻结前添加人工意见').click()
      await author.getByLabel('风险补充').fill('请勿推测延期责任。')
      await author.getByLabel('计划补充').fill('请在例会上确认样本进度。')
      const task=db.prepare('SELECT task FROM drafts').get().task
      const path='tasks/'+task
      const v5='threads/'+task+'/5'
      const before=await press(author,'冻结五段私稿',path+'/v4')
      assert.equal(before.item.snapshot,'C51')
      assert.equal(before.item.version,4)
      assert.equal(before.item.sections[1].comment,'请勿推测延期责任。')
      assert.equal(before.item.sections[3].comment,'请在例会上确认样本进度。')
      proof.risk=await press(author,'调查风险与完成数',path+'/risk-review')
      assert.deepEqual(proof.risk.draft,{count:12,owner:'测试组',reason:'未核实'})
      assert.deepEqual(proof.risk.tools.map(x=>x.source).sort(),['numbers','risk'])
      assert.equal(proof.risk.digest,before.digest)
      proof.originalApproval=await review(author,other,4)
      const inspect=await press(author,'核对接收人',path+'/v4/audience',200)
      assert.equal(inspect.approval,proof.originalApproval)
      assert.equal(inspect.receipt,null)
      const scope=user=>({project:'PAY',user})
      permission(db,scope('林'),'PREV',1,false)
      const route=path+'/comparison'
      const command=action=>request(site,a,route,{action,base:before.digest})
      const stale=await client(browser,site,'author',errors)
      await reopen(stale,4)
      for(const page of [author,stale]) {
        const state=await press(page,'检查上期依据',route)
        assert.deepEqual(state,{stage:'missing',comparison:null})
      }
      proof.noData=(await command('save')).status
      assert.equal(proof.noData,400)
      const race=await Promise.all([author,stale].map(async page=>{
        const response=page.waitForResponse(r=>r.url().endsWith(route))
        await click(page,'登记补数请求')
        return {page,status:(await response).status()}
      }))
      proof.concurrent=race.map(r=>r.status).sort()
      assert.deepEqual(proof.concurrent,[201,409])
      const loser=race.find(r=>r.status===409).page
      await loser.getByText('版本已变化，请重新打开').waitFor()
      if(loser===author) await press(author,'检查上期依据',route)
      await stale.close()
      proof.denied=(await command('load')).status
      assert.equal(proof.denied,403)
      assert.equal(db.prepare("SELECT count(*) n FROM evidence_snapshot WHERE id='C52'").get().n,0)
      assert.deepEqual((await request(site,a,path+'/latest')).body,before)
      permission(db,scope('林'),'PREV',1,true)
      const preview=await press(author,'核验并补入上期',route)
      assert.equal(preview.comparison,'本期 12 项，上期 9 项，增加 3 项。')
      after=(await press(author,'确认对比并另存 v5',route)).saved
      proof.staleSave=(await command('save')).status
      assert.equal(proof.staleSave,409)
      assert.equal(after.item.snapshot,'C52')
      assert.equal(after.item.version,5)
      assert.deepEqual(differences(before.item,after.item),['completed'])
      assert.deepEqual(before.view.references,after.view.references.slice(0,-1))
      assert.match(after.view.references.at(-1),/PREV v1 · C52/)
      assert.deepEqual(before.item.sections[2].facts,after.item.sections[2].facts.slice(0,-1))
      assert.equal(after.item.sections[2].facts.at(-1).text,preview.comparison)
      for(const i of [0,1,3,4]) assert.deepEqual(after.view.blocks[i],before.view.blocks[i])
      const bindings=item=>item.sections.map(s=>({key:s.key,refs:s.facts.map(f=>f.ref)}))
      proof.original={digest:before.digest,view:before.view,snapshot:before.item.snapshot,bindings:bindings(before.item)}
      proof.revised={digest:after.digest,view:after.view,snapshot:after.item.snapshot,bindings:bindings(after.item)}
      proof.old=(await request(site,a,path+'/v4/deliver',body(before.digest))).status
      proof.unapproved=(await request(site,a,v5+'/deliver',body(after.digest))).status
      assert.deepEqual([proof.old,proof.unapproved],[403,403])
      proof.approval=await review(author,other,5)
      assert.notEqual(proof.approval,proof.originalApproval)
      proof.word=await word(author,after)
      const audiencePath=v5+'/audience'
      const plan=await press(author,'核对接收人',audiencePath,200)
      assert.deepEqual(plan.recipients,recipients)
      assert.equal(plan.approval,proof.approval)
      permission(db,scope('周'),'PREV',1,false)
      await press(author,'确认向六人交付',v5+'/deliver',403)
      proof.blocked=(await press(author,'核对接收人',audiencePath,200)).action
      assert.equal(proof.blocked,'stop')
      assert.equal(db.prepare('SELECT count(*) n FROM deliveries').get().n,0)
      permission(db,scope('周'),'PREV',1,true)
      await press(author,'核对接收人',audiencePath,200)
      receipt=proof.receipt=await press(author,'确认向六人交付',v5+'/deliver')
      assert.equal(receipt.digest,after.digest)
      assert.equal(receipt.version,5)
      proof.readers=await audience(site,receipt,after)
      await author.close()
      await other.close()
    })
    proof.recovery=await boot(async(site,db)=>{
      const page=await client(browser,site,'author',errors)
      const a=await login(site,'author')
      const route='threads/'+receipt.task+'/5'
      proof.expired=(await request(site,oldToken,route+'/audience')).status
      assert.equal(proof.expired,401)
      await reopen(page,5)
      const plan=await press(page,'核对接收人',route+'/audience',200)
      assert.equal(plan.receipt,receipt.id)
      assert.equal(plan.approval,proof.approval)
      assert.deepEqual((await request(site,a,route+'/deliver',body(after.digest))).body,receipt)
      proof.restored=await audience(site,receipt,after)
      await page.getByLabel(/确认关闭六人收件链接/).check()
      const undo='deliveries/'+receipt.id+'/retract'
      proof.withdrawn=await press(page,'撤回 v5',undo)
      proof.closed=await audience(site,receipt,after,true)
      assert.deepEqual((await request(site,a,undo,{confirm:true,digest:after.digest})).body,proof.withdrawn)
      assert.deepEqual((await request(site,a,route+'/deliver',body(after.digest))).body,receipt)
      assert.equal((await press(page,'核对接收人',route+'/audience',200)).withdrawn,true)
      await page.getByText('已撤回 v5，保留交付回执。').waitFor()
      proof.records=Object.fromEntries(['drafts','editions','approvals','deliveries','inbox','delivery_outbox'].map(table=>
        [table,db.prepare('SELECT count(*) n FROM '+table).get().n]))
      assert.deepEqual(Object.values(proof.records),[1,2,2,1,6,2])
      assert.equal(db.prepare('SELECT approval FROM delivery_approval').get().approval,proof.approval)
      assert.equal(db.prepare('SELECT revision FROM delivery_links').get().revision,2)
      await page.close()
    })
    assert.deepEqual(errors,[])
    assert.deepEqual([proof.creation,proof.recovery],[5,0])
    const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
    writeFileSync('.local/graduate.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,proof},null,2))
    console.log('GRADUATE PASS',proof.creation,proof.recovery,proof.concurrent.join(','),proof.records.deliveries,
      proof.readers.filter(x=>x===200).length,proof.closed.filter(x=>x===403).length,proof.word.bytes)
  } finally { await browser.close() }
})
