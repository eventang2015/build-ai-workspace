import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync,writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { openEncoder } from '../../encoder/runtime.mjs'
import { assets } from '../../workbench/workspace.mjs'
import { startTeam } from '../../workbench/team.mjs'
import { selectModel,build } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { peakBytes } from '../../scripts/peak.ts'
import { complete } from '../../src/model.ts'
import { properties } from '../../src/tokenizer.ts'
import { recipients } from '../../src/sharing.ts'
import { permission } from '../../src/snapshot.ts'
import { budget,secret,summary } from './sample.ts'

export async function check(ui) {
  mkdirSync('.local',{recursive:true})
  const path=join(mkdtempSync('.local/share-'),'desk.sqlite')
  const card=selectModel()
  await withModel(card,async(readyMs,pid)=>{
    const {window,template}=await properties()
    const templateHash=createHash('sha256').update(template).digest('hex')
    const calls=[]
    const encoder=await openEncoder()
    let site
    try {
      site=await startTeam(path,{mode:'qwen',invoke:async(messages,options)=>{
        const start=performance.now()
        const result=await complete(messages,options)
        calls.push({messages,result,ms:Math.round(performance.now()-start)})
        return result
      }},{encode:encoder.encode,assets:ui?await assets():undefined})
      const {db,origin}=site
      const api=async(token,path,body,expected=body?201:200,key)=>{
        const response=await fetch(origin+'/api/'+path,{
          method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
          headers:{Origin:origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),
            ...(key?{'Idempotency-Key':key}:{})}
        })
        const data=await response.json()
        assert.equal(response.status,expected,JSON.stringify(data))
        return data
      }
      const login=async handle=>(await api(null,'login',{handle})).token
      const token=await login('author')
      const six=await Promise.all(['member','reader1','reader2','reader3','reader4','reader5'].map(login))
      const guest=await login('guest')
      const sources=[await budget(db,token,encoder.encode,false),await budget(db,token,encoder.encode,true)]
      for(const source of sources) {
        for(const [i,t] of six.entries()) {
          const file=await api(t,'projects/PAY/files/'+source,undefined,i<2?200:403)
          assert.equal(JSON.stringify(file).includes(secret),i<2)
        }
      }
      const rows=[]
      for(let i=0;i<10;i++) {
        const required=i>=5
        const doc=sources[Number(required)]
        const original=await api(token,'tasks',{project:'PAY',documents:[doc,'KEEP']},201,'weekly-'+i)
        const path='tasks/'+original.id+'/v4'
        const first=await api(token,path,{note:summary})
        assert.ok(JSON.stringify(first.view).includes(secret))
        assert.ok(JSON.stringify(first.view).includes(summary))
        const plan=await api(token,path+'/audience')
        assert.equal(plan.action,required?'stop':'rebuild')
        const stale={confirm:true,recipients,digest:first.digest}
        await api(token,path+'/deliver',stale,403)
        const offset=calls.length
        const next=await api(token,path+'/rebuild',{},required?403:201)
        const row={original:original.id,required,action:plan.action,offset}
        rows.push(row)
        if(required) {
          assert.equal(calls.length,offset)
          continue
        }
        const requests=calls.slice(offset)
        assert.equal(requests.length,2)
        const prompts=JSON.stringify(requests.map(r=>r.messages))
        assert.match(prompts,/九十天/)
        for(const forbidden of [doc,secret,summary,'BP730','金色方案','63 万元','budget-']) {
          assert.ok(!prompts.includes(forbidden))
          assert.ok(!JSON.stringify(next).includes(forbidden))
        }
        assert.match(JSON.stringify(next.view),/本周首次完成12项/)
        assert.match(JSON.stringify(next.view),/延期原因未核实/)
        assert.equal(next.item.note,'仅使用六位接收人共同可读的资料。')
        const child='tasks/'+next.item.task+'/v4'
        await api(token,child+'/deliver',stale,400)
        const approve={...stale,digest:next.digest}
        await api(token,child+'/deliver',approve,403)
        const note=await api(token,'threads/'+next.item.task+'/4/comments',{block:'risk',body:'请核对重建后的受众'})
        await api(token,'comments/'+note.id+'/assign',{user:'陈'})
        const review=await api(six[0],'comments/'+note.id)
        assert.deepEqual(review.view,next.view)
        await api(six[0],'comments/'+note.id+'/approve',{...approve,assignment:review.assignment})
        const clicked=i===0&&ui?await ui(origin,original.draft.draftId,next):null
        const receipt=await api(token,child+'/deliver',approve)
        if(clicked) assert.equal(clicked,receipt.id)
        assert.deepEqual(await api(token,child+'/deliver',approve),receipt)
        const link='deliveries/'+receipt.id
        for(const t of six) assert.deepEqual((await api(t,link)).view,next.view)
        await api(guest,link,undefined,403)
        Object.assign(row,{receipt,view:next.view})
      }
      assert.equal(calls.length,30)
      const links=rows.filter(r=>r.receipt)
      assert.equal(new Set(links.map(r=>r.receipt.id)).size,5)
      assert.equal(db.prepare('SELECT count(*) n FROM deliveries').get().n,5)
      assert.equal(db.prepare('SELECT count(*) n FROM inbox').get().n,30)
      for(const r of rows) assert.equal(db.prepare('SELECT count(*) n FROM deliveries WHERE task=?').get(r.original).n,0)
      const link='deliveries/'+links[0].receipt.id
      // 只在这次新建的实验库改工作底稿，观察链接会不会跟着漂移。
      const changed=db.prepare("UPDATE drafts SET body=json_set(body,'$.markdown',?) WHERE task=?")
        .run('临时工作文字，未冻结',links[0].receipt.task)
      assert.equal(changed.changes,1)
      assert.deepEqual((await api(six[2],link)).view,links[0].view)
      permission(db,{project:'PAY',user:recipients[2]},'KEEP',1,false)
      await api(six[2],link,undefined,403)
      assert.deepEqual((await api(six[0],link)).view,links[0].view)
      const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
      const record={card,build,readyMs,window,templateHash,peak,rows,calls}
      writeFileSync('.local/sharing.json',JSON.stringify(record,null,2))
      console.log('SHARING PASS',rows.length,links.length,rows.length-links.length,calls.length)
    } finally {
      try {await site?.close()} finally {await encoder.close()}
    }
  })
}
if(import.meta.main) await check()
