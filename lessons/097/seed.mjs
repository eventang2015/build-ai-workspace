import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { request,login } from '../069/archive.mjs'
import { recipients } from '../../src/approval.ts'
import { pending,initReceiver,acknowledge,consume } from '../../src/outbox.ts'
import { version,digest } from '../../src/restore.ts'
import { claims } from './pack.mjs'

export async function seed(site,dir) {
  const {db}=site
  assert.equal(version(db),0)
  const a=await login(site,'author'),b=await login(site,'member')
  const reader=await login(site,'reader1')
  site.codes.clear()
  const post=async(token,path,body,key='setup')=>{
    const response=await fetch(site.origin+'/api/'+path,{redirect:'error',method:'POST',
      headers:{Origin:site.origin,Authorization:'Bearer '+token,'Content-Type':'application/json','Idempotency-Key':key},
      body:JSON.stringify(body)})
    assert.equal(response.status,201,path)
    return response.json()
  }
  const bytes=readFileSync(new URL('../052/shared.md',import.meta.url))
  const attachment=await post(a,'files/team',{project:'PAY',file:'shared.md',base64:bytes.toString('base64'),recipients})
  assert.equal(attachment.hash,digest(bytes))
  async function assign(id,key) {
    const task=(await post(a,'tasks',{project:'PAY',documents:[id]},key)).id
    const {digest}=await post(a,'tasks/'+task+'/v4',{note:'请核对本次交付。'})
    const comment=await post(a,'threads/'+task+'/4/comments',{block:'risk',body:'请检查阻塞依据。'})
    const assignment=await post(a,'comments/'+comment.id+'/assign',{user:'陈'})
    return {task,digest,comment:comment.id,assignment:assignment.id}
  }
  const done=await assign(attachment.id,'published')
  const approved={digest:done.digest,confirm:true,recipients}
  const approval=await post(b,'comments/'+done.comment+'/approve',{...approved,assignment:done.assignment})
  const receipt=await post(a,'tasks/'+done.task+'/v4/deliver',approved)
  assert.equal((await request(site,reader,'deliveries/'+receipt.id)).status,200)
  const next=await assign('KEEP','pending')
  const bus=new DatabaseSync(join(dir,'north.sqlite.notifications.sqlite'))
  try {
    initReceiver(bus)
    const event=pending(db)
    assert.equal(event.delivery,receipt.id)
    const result=consume(bus,event)
    assert.equal(result.state,'applied')
    acknowledge(db,event,result.receipt)
    assert.equal(pending(db),undefined)
  } finally {bus.close()}
  const initial=claims(db)
  assert.equal(initial.receipts[0].approval,approval.id)
  assert.equal(initial.receipts[0].actor,'陈')
  assert.equal(initial.inbox.length,6)
  assert.equal(initial.drafts.length,2)
  return {done,approval,receipt,next,initial,attachment:attachment.id,old:a}
}

export async function confirm(site,dir,sample) {
  const {db}=site
  const {done,receipt,next,initial,attachment,old}=sample
  const a=await login(site,'author'),b=await login(site,'member')
  const reader=await login(site,'reader1')
  site.codes.clear()
  const status=async(token,path)=>(await request(site,token,path)).status
  const tasks='tasks/'+done.task+'/v4'
  const oldSession=await status(old,tasks)
  assert.equal(oldSession,401)
  const original=await request(site,a,tasks)
  assert.equal(original.body.digest,done.digest)
  const file='projects/PAY/files/'+attachment
  const link='deliveries/'+receipt.id
  const results=[await status(reader,file),await status(reader,link),await status(b,file),await status(b,link)]
  assert.deepEqual(results,[403,403,200,200])
  const assigned=(await request(site,b,'reviews')).body
  const todo=assigned.filter(r=>r.task===next.task)
  assert.equal(todo.length,1)
  assert.equal(todo[0].id,next.assignment)
  assert.equal((await request(site,b,'comments/'+next.comment)).body.assignment,next.assignment)
  assert.deepEqual(claims(db),initial)
  assert.equal(pending(db),undefined)
  assert.equal(db.prepare('SELECT count(*) n FROM approvals WHERE task=?').get(next.task).n,0)
  const index=db.prepare('SELECT * FROM handover WHERE assignment=?')
  assert.equal(index.get(next.assignment).delivery,null)
  assert.equal(index.get(done.assignment).delivery,receipt.id)
  assert.equal(index.get(next.assignment).assignee,'陈')
  const bus=new DatabaseSync(join(dir,'north.sqlite.notifications.sqlite'),{readOnly:true})
  try {
    const row=bus.prepare('SELECT n.writes,s.receipt FROM notifications n JOIN seen s USING(delivery) WHERE n.delivery=?').get(receipt.id)
    assert.equal(row.writes,1)
    assert.equal(row.receipt,initial.receipts[0].receipt)
    return {oldSession,results,pending:todo.length,assignedTo:'陈',writes:row.writes,delivered:initial.receipts.length}
  } finally {bus.close()}
}
