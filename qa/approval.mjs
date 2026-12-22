import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { recipients } from '../src/sharing.ts'
import { selectModel,build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { peakBytes } from '../scripts/peak.ts'
import { complete } from '../src/model.ts'
import { properties } from '../src/tokenizer.ts'
import { workspace } from '../workbench/workspace.mjs'

mkdirSync('.local',{recursive:true})
const path=join(mkdtempSync('.local/approval-'),'desk.sqlite')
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
    const {origin,db}=site
    const denials=[]
    const api=async(token,path,body,expected=body?201:200,key)=>{
      const response=await fetch(origin+'/api/'+path,{
        method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
        headers:{Origin:origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),
          ...(key?{'Idempotency-Key':key}:{})}
      })
      const data=await response.json()
      assert.equal(response.status,expected,path+' '+JSON.stringify(data))
      if(expected>=400) denials.push({path,status:response.status,message:data.message})
      if(expected>=400) assert.doesNotMatch(JSON.stringify(data),/PAY-103|未核实|核实风险|九十天|12项|所选资料/)
      return data
    }
    const login=async handle=>(await api(null,'login',{handle})).token
    const author=await login('author'),reviewer=await login('member'),guest=await login('guest')
    const normal=[],revoked=[]
    const stages=['转交前','待办后','打开评论后','复核后','发送前']
    for(let i=0;i<10;i++) {
      const offset=denials.length
      const stage=i-5
      const {id}=await api(author,'tasks',{project:'PAY',documents:['KEEP']},201,'case-'+i)
      const base='tasks/'+id+'/v4'
      const before=await api(author,base,{note:'依据本期事件、工单及所选资料整理。'})
      const mark=async version=>{
        const body='请核实风险 '+i+' v'+version
        const {id:cid}=await api(author,'threads/'+id+'/'+version+'/comments',{block:'risk',body})
        return {cid,body,url:'comments/'+cid}
      }
      const hand=async note=>api(author,note.url+'/assign',{user:'陈'})
      const open=async(note,original)=>{
        const inbox=await api(reviewer,'reviews')
        assert.ok(inbox.some(r=>r.task===id && r.comment===note.cid && r.version===original.item.version))
        const current=await api(reviewer,note.url)
        assert.deepEqual(current.view,original.view)
        assert.equal(current.assignment,note.assignment)
        assert.ok(current.comments.some(c=>c.id===note.cid && c.body===note.body && c.block==='risk'))
      }
      const note=await mark(4)
      const input={confirm:true,digest:before.digest,recipients}
      const review=note.url+'/approve'
      const deliver=base+'/deliver'
      await api(author,review,input,403)
      await api(guest,note.url,undefined,403)
      if(stage!==0) note.assignment=(await hand(note)).id
      const decision={...input,assignment:note.assignment}
      if(stage<0 || stage>=2) await open(note,before)
      if(stage<0 || stage>=3) {
        const result=await api(reviewer,review,decision)
        assert.equal(result.version,4)
        assert.equal(result.actor,'陈')
      }
      if(stage===4) assert.ok((await api(author,base+'/audience')).approval)
      if(stage>=0) {
        const set=db.prepare("UPDATE reviewers SET active=?,revision=revision+1 WHERE user='陈' AND project='PAY'")
        assert.equal(set.run(0).changes,1)
        await api(author,note.url+'/assign',{user:'陈'},403)
        await api(reviewer,'reviews',undefined,403)
        await api(reviewer,note.url,undefined,403)
        await api(reviewer,'threads/'+id+'/4',undefined,403)
        await api(reviewer,review,decision,403)
        await api(author,deliver,input,403)
        assert.equal(set.run(1).changes,1)
        assert.deepEqual(await api(reviewer,'reviews'),[])
        await api(reviewer,note.url,undefined,403)
        await api(author,deliver,input,403)
        assert.equal(db.prepare('SELECT count(*) n FROM deliveries WHERE task=?').get(id).n,0)
        revoked.push({task:id,comment:note.cid,stage:stages[stage],deliveries:0,denials:denials.slice(offset)})
        continue
      }
      const url='threads/'+id+'/5'
      const edit=await api(author,'threads/'+id+'/4/edit',{base:before.digest,note:'根据所选资料、工单和本期事件整理。'})
      assert.equal(edit.version,5)
      const after=await api(author,'tasks/'+id+'/latest')
      assert.notEqual(before.digest,after.digest)
      const second={...input,digest:after.digest}
      await open(note,before)
      await api(reviewer,review,decision,409)
      await api(author,deliver,input,403)
      await api(author,url+'/deliver',second,403)
      const next=await mark(5)
      next.assignment=(await hand(next)).id
      await open(next,after)
      const approved=await api(reviewer,next.url+'/approve',{...second,assignment:next.assignment})
      await api(author,url+'/deliver',{...second,recipients:recipients.slice(1)},400)
      const receipt=await api(author,url+'/deliver',second)
      assert.deepEqual(await api(author,url+'/deliver',second),receipt)
      assert.equal(receipt.version,5)
      assert.equal(receipt.digest,after.digest)
      const final=await api(reviewer,'deliveries/'+receipt.id)
      assert.deepEqual(final.view,after.view)
      const row=db.prepare(`SELECT a.id,a.actor,a.audience,a.version,a.digest FROM delivery_approval l
        JOIN approvals a ON a.id=l.approval WHERE l.delivery=?`).get(receipt.id)
      assert.deepEqual({...row},{id:approved.id,actor:'陈',audience:JSON.stringify(recipients),
        version:5,digest:receipt.digest})
      normal.push({task:id,first:note.cid,second:next.cid,receipt,approval:row,denials:denials.slice(offset)})
    }
    assert.equal(db.prepare('SELECT count(*) n FROM deliveries').get().n,5)
    assert.equal(db.prepare('SELECT count(*) n FROM inbox').get().n,30)
    assert.equal(db.prepare('SELECT count(*) n FROM approvals').get().n,12)
    assert.equal(calls.length,20)
    const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
    const record={card,build,window,templateHash,readyMs,peak,calls,normal,revoked}
    writeFileSync('.local/approvals.json',JSON.stringify(record,null,2))
    console.log('APPROVAL PASS',normal.length,revoked.length,calls.length)
  } finally {await site.close()}
})
