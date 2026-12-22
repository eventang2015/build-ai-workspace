import test from 'node:test'
import assert from 'node:assert/strict'
import { openTeam, login, member, logout, LoginRequired, KeyConflict, MissingTask } from '../src/team.ts'
import { taskService, readTask } from '../src/tasks.ts'
import { InvalidRequest, ReportDenied, type Engine } from '../src/application.ts'
import { permission } from '../src/snapshot.ts'

const engine:Engine={mode:'fixed',invoke:async(_messages,{schema})=>{
  const properties=(schema as {properties:object}|undefined)?.properties
  const content=!properties?'本周首次完成12项。':Object.hasOwn(properties,'done')?
    '{"done":2,"blocked":["PAY-103"]}':'{"blocked":"PAY-103","owner":"测试组","due":"12月22日前","source":"M1"}'
  return {content,usage:null,finish:'fixed'}
}}

const req={project:'PAY'}
test('047 登录、过期、退出和项目成员是四个不同判断',t=>{
  const db=openTeam(':memory:')
  t.after(()=>db.close())
  const a=login(db,{handle:'author'})
  assert.deepEqual(member(db,a.token,'PAY'),{project:'PAY',user:'林'})
  assert.throws(()=>login(db,{handle:'member',user:'林'}),InvalidRequest)
  assert.throws(()=>member(db,login(db,{handle:'member'}).token,'OPS'),ReportDenied)
  assert.throws(()=>member(db,login(db,{handle:'guest'}).token,'PAY'),ReportDenied)
  logout(db,a.token)
  assert.throws(()=>member(db,a.token,'PAY'),LoginRequired)
  const b=login(db,{handle:'member'})
  db.exec('UPDATE sessions SET expires=0')
  assert.throws(()=>member(db,b.token,'PAY'),LoginRequired)
})

test('047 并发时先提交登记，另一成员同键独立登记，同键换参数拒绝',async t=>{
  const db=openTeam(':memory:')
  t.after(()=>db.close())
  const a=login(db,{handle:'author'}).token
  const b=login(db,{handle:'member'}).token
  let calls=0
  const submit=taskService(db,{mode:'fixed',invoke:(...args)=>{
    assert.equal(db.isTransaction,false)
    calls++
    return engine.invoke(...args)
  }})
  const first=submit(a,'pay',req)
  const repeat=await submit(a,'pay',req)
  assert.equal(repeat.state,'running')
  const ready=await first
  assert.equal(ready.id,repeat.id)
  assert.equal(ready.draft?.count,12)
  assert.equal(calls,3)
  const retry=await submit(a,'pay',req)
  assert.deepEqual(retry,ready)
  await assert.rejects(submit(a,'pay',{...req,first:'total'}),KeyConflict)
  await assert.rejects(submit(a,'',req),InvalidRequest)
  assert.equal(calls,3)
  assert.throws(()=>readTask(db,b,ready.id),MissingTask)
  const separate=await submit(b,'pay',req)
  assert.notEqual(separate.id,ready.id)
  assert.equal(separate.draft?.preference.first,'total')
  assert.equal(calls,6)
  permission(db,{user:'林',project:'PAY'},'BAD',1,false)
  assert.throws(()=>readTask(db,a,ready.id),ReportDenied)
  assert.equal(readTask(db,b,separate.id).state,'ready')
})

test('047 退出时的迟到回答不入库，失败重放不启动模型',async t=>{
  const db=openTeam(':memory:')
  t.after(()=>db.close())
  const a=login(db,{handle:'author'}).token
  let calls=0
  const submit=taskService(db,{mode:'fixed',invoke:(...args)=>{
    if(++calls===3) logout(db,a)
    return engine.invoke(...args)
  }})
  await assert.rejects(submit(a,'key',req),LoginRequired)
  const again=await submit(login(db,{handle:'author'}).token,'key',req)
  assert.equal(again.state,'failed')
  assert.equal(calls,3)
  assert.equal(db.prepare('SELECT count(*) AS n FROM drafts').get()?.n,0)
})

test('047 门店迁移，同一键同时提交两种顺序只保留首次决定',async t=>{
  const db=openTeam(':memory:')
  t.after(()=>db.close())
  const a=login(db,{handle:'author'}).token
  const submit=taskService(db,engine)
  const first=submit(a,'shop-week',{first:'total',project:'PAY'})
  await assert.rejects(submit(a,'shop-week',{project:'PAY',first:'risk'}),KeyConflict)
  const ready=await first
  assert.deepEqual(await submit(a,'shop-week',{project:'PAY',first:'total'}),ready)
  assert.equal(ready.draft?.preference.first,'total')
})
