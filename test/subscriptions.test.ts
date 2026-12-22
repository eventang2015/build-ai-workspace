import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewSample } from '../lessons/075/sample.ts'
import { taskService } from '../src/tasks.ts'
import { ReportDenied } from '../src/errors.ts'
import { KeyConflict } from '../src/team.ts'
import { resolveOrder } from '../src/preferences.ts'
import { fingerprint } from '../src/vector.ts'
import { permission } from '../src/snapshot.ts'
import { initSubscriptions,changeRule,receiveTick,executeDraft,notify,subscription,windowFor } from '../src/subscriptions.ts'

const rule={active:true,zone:'Asia/Shanghai',trigger:'friday'} as const
const event={kind:'friday',at:Date.parse('2026-12-25T01:05:00Z'),id:'first',first:'total'} as const
const who={project:'PAY',user:'林'}

async function setup(t:{after:(fn:()=>void)=>void},interrupt=false) {
  const {db,a,b}=await reviewSample(t)
  initSubscriptions(db)
  changeRule(db,a,rule)
  let calls=0
  const submit=taskService(db,{mode:'fixed',invoke:async(_,{schema})=>{
    calls++
    if(interrupt) changeRule(db,a,{active:false})
    return {content:schema?'{"done":2,"blocked":["PAY-103"]}':'本周首次完成12项。',usage:null,finish:'fixed'}
  }},async()=>({model:fingerprint,values:Float32Array.from({length:512},(_,i)=>Number(!i))}))
  const id=receiveTick(db,a,event)!
  return {db,a,b,id,submit,calls:()=>calls}
}

test('079 同一时刻按订阅时区判断，定时窗口和工单窗口都排除右边界',()=>{
  assert.equal(windowFor(rule,event),'2026-12-25')
  assert.equal(windowFor({...rule,zone:'UTC'},event),null)
  assert.equal(windowFor(rule,{...event,at:event.at+55*60000}),null)
  const r={...rule,trigger:'issue'} as const
  const tick={...event,kind:'issue',ticket:'PAY-103',at:Date.parse('2026-12-25T09:59:59Z')} as const
  assert.equal(windowFor(r,tick),'2026-12-25')
  assert.equal(windowFor(r,{...tick,at:tick.at+1000}),null)
  assert.equal(windowFor(r,{...tick,ticket:'PAY-101'}),null)
  assert.equal(windowFor(rule,{...event,at:event.at-86400000}),null)
})

test('079 重复消息和同周期不同消息只写一次私稿，退订后不补提醒',async t=>{
  const {db,a,b,id,submit,calls}=await setup(t)
  const previous=resolveOrder(db,who)
  assert.equal(receiveTick(db,a,event),id)
  assert.equal(receiveTick(db,a,{...event,id:'other'}),id)
  assert.throws(()=>receiveTick(db,a,{...event,first:'risk'}),KeyConflict)
  await assert.rejects(executeDraft(db,b,id,submit),ReportDenied)
  await Promise.all([executeDraft(db,a,id,submit),executeDraft(db,a,id,submit)])
  assert.equal(calls(),2)
  assert.deepEqual(resolveOrder(db,who),previous)
  assert.equal(subscription(db,a).jobs[0].state,'ready')
  assert.deepEqual(subscription(db,b).jobs,[])
  changeRule(db,a,{active:false})
  notify(db,a,id)
  assert.equal(db.prepare('SELECT state FROM reminder_outbox').get()?.state,'suppressed')
  assert.equal(db.prepare('SELECT count(*) n FROM private_reminders').get()?.n,0)
})

test('079 排队后重新订阅不会恢复旧任务，失去资料许可也不执行',async t=>{
  for(const reason of ['rule','permission']) {
    const {db,a,id,calls,submit}=await setup(t)
    if(reason==='rule') {
      changeRule(db,a,{active:false})
      changeRule(db,a,rule)
    } else permission(db,who,'KEEP',1,false)
    await executeDraft(db,a,id,submit)
    assert.equal(calls(),0)
    assert.equal(subscription(db,a).jobs[0].state,'stopped')
  }
})

test('079 推理中退订会阻断后续调用和新增私稿',async t=>{
  const {db,a,id,calls,submit}=await setup(t,true)
  const count=()=>db.prepare('SELECT count(*) n FROM drafts').get()?.n
  const original=count()
  await assert.rejects(executeDraft(db,a,id,submit),ReportDenied)
  assert.equal(calls(),1)
  assert.equal(count(),original)
  assert.equal(subscription(db,a).jobs[0].state,'failed')
  assert.equal(db.prepare('SELECT count(*) n FROM reminder_outbox').get()?.n,0)
})
