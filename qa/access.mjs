import { organizations } from '../workbench/workspace.mjs'
import { evaluateAccess } from '../src/access.ts'
import { recipients } from '../src/approval.ts'
import matrix from '../lessons/066/matrix.json' with {type:'json'}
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
const dir=mkdtempSync('.local/rights-')
const files={north:join(dir,'north.sqlite'),south:join(dir,'south.sqlite')}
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
      const {origin,db,codes}=group.sites.north
      async function api(token,path,status,body,observation) {
        const res=await fetch(origin+'/api/'+path,{
          method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json',
            ...(token?{Authorization:'Bearer '+token}:{}),'Idempotency-Key':'rights'},
          body:body?JSON.stringify(body):undefined})
        if(observation) observation.status=res.status
        assert.equal(res.status,status,path)
        if(status===403) {
          const error=await res.json()
          assert.equal(error.message,'无访问权')
          assert.doesNotMatch(JSON.stringify(error),/PAY-103|KEEP|首次完成|运营|密级|allow|deny/)
          return
        }
        if(path.endsWith('/word')) {
          const bytes=Buffer.from(await res.arrayBuffer())
          assert.equal(bytes.subarray(0,2).toString(),'PK')
          return bytes.length
        }
        return res.json()
      }
      const people=new Map()
      for(const handle of ['author','member','reader1']) {
        const page=await browser.newPage({viewport:{width:1180,height:900}})
        page.setDefaultTimeout(60000)
        page.on('pageerror',e=>errors.push(e.name))
        await page.route('**/*',r=>{
          if(r.request().url().startsWith(origin+'/')) return r.continue()
          errors.push('unexpected origin')
          return r.abort()
        })
        await page.goto(origin)
        await page.getByLabel('本地账号').fill(handle)
        await page.getByLabel('临时口令').fill(codes.get(handle))
        const response=page.waitForResponse(r=>r.url().endsWith('/login'))
        await page.getByRole('button',{name:'登录工作台'}).click()
        const {token,user}=await (await response).json()
        people.set(handle,{page,token,user})
      }
      const a=people.get('author').token
      const {id}=await api(a,'tasks',201,{project:'PAY',documents:['KEEP']})
      const {digest}=await api(a,'tasks/'+id+'/v4',201,{note:'按照本期工单和事件整理。'})
      const comment=await api(a,'threads/'+id+'/4/comments',201,{block:'risk',body:'请核实风险。'})
      const assignment=await api(a,'comments/'+comment.id+'/assign',201,{user:'陈'})
      const url='documents/'+id+'/4'
      await api(null,url,401)
      const observer=people.get('reader1').token
      await api(observer,url,403)
      const allow=db.prepare('INSERT INTO document_rules VALUES(?,4,?,?,?,?)')
      allow.run(id,'user','周','read','allow')
      allow.run(id,'user','周','export','allow')
      const source=db.prepare("UPDATE evidence_access SET allowed=? WHERE project='PAY' AND user='周' AND source='D' AND version=1")
      assert.ok(source.run(0).changes>0)
      await api(observer,url,403)
      source.run(1)
      const clearance=db.prepare("UPDATE project_rights SET clearance=? WHERE project='PAY' AND user='陈'")
      for(const row of matrix) {
        if(row.phase==='department') allow.run(id,'department','运营','read','deny')
        if(row.phase==='clearance') clearance.run(1)
        if(row.phase==='restored') clearance.run(2)
        const {page,token,user}=people.get(row.account)
        await page.goto(origin+'/#document/'+id+'/4')
        await page.getByRole('heading',{name:'只读周报'}).waitFor()
        await page.getByRole('button',{name:'重新核对权限'}).click()
        if(row.read===200) {
          await page.getByText(/本周首次完成12项/).waitFor()
          if(row.account==='reader1') await page.getByRole('region',{name:'已授权的只读正文'}).screenshot({path:'.local/read-only.png'})
        } else {
          await page.getByRole('alert').filter({hasText:'无访问权'}).waitFor()
          assert.doesNotMatch(await page.locator('body').innerText(),/PAY-103|KEEP|首次完成|运营|密级/)
        }
        for(const [index,act] of ['read','review','export'].entries()) {
          const decision=evaluateAccess(db,user,id,4,act)
          assert.equal(decision.reason,row.reasons[index])
          assert.equal(decision.allowed,row[act]<400)
          const path=act==='read'?'documents/'+id+'/4':act==='review'?'comments/'+comment.id+'/approve':'tasks/'+id+'/v4/word'
          const body=act==='review'?{digest,assignment:assignment.id,confirm:true,recipients}:undefined
          const response={}
          const result=await api(token,path,row[act],body,response)
          if(act==='read'&&row.read===200) assert.equal(result.digest,digest)
          checks.push({phase:row.phase,account:row.account,act,status:response.status,decision,
            ...(act==='export'&&result?{bytes:result}:{})})
        }
      }
      assert.equal(checks.length,18)
      assert.equal(db.prepare('SELECT count(*) n FROM approvals').get().n,1)
      assert.equal(calls.length,2)
      assert.deepEqual(errors,[])
      const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
      const data={card,build,window,templateHash,readyMs,peak,edge:browser.version(),checks,calls}
      writeFileSync('.local/access.json',JSON.stringify(data,null,2))
      console.log('ACCESS PASS',checks.length,calls.length,checks.filter(c=>c.status===403).length)
    } finally {await browser.close()}
  } finally {await group.close()}
})
