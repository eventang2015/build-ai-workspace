import test from 'node:test'
import assert from 'node:assert/strict'
import { openTeam,login,MissingTask,logout,LoginRequired } from '../src/team.ts'
import { events,cancel,record,AlreadyEnded } from '../src/progress.ts'
import { taskService,readTask } from '../src/tasks.ts'
import { InvalidRequest } from '../src/errors.ts'

const req={project:'PAY'}

test('049 取消时迟到的生成返回不得把任务改为完成',async t=>{
  const db=openTeam(':memory:')
  t.after(()=>db.close())
  const token=login(db,{handle:'author'}).token
  function gate() {
    let resolve!:()=>void
    const promise=new Promise<void>(done=>{resolve=done})
    return {promise,resolve}
  }
  const started=gate(),release=gate()
  const submit=taskService(db,{mode:'fixed',invoke:async()=>{
    started.resolve()
    await release.promise
    return {content:'{"done":2,"blocked":["PAY-103"]}',usage:null,finish:'fixed'}
  }})
  const running=submit(token,'x',req)
  const {id}=await submit(token,'x',req)
  await started.promise
  const other=login(db,{handle:'author'}).token
  assert.throws(()=>events(db,other,id,0),MissingTask)
  assert.throws(()=>cancel(db,other,id),MissingTask)
  assert.equal(cancel(db,token,id).state,'cancelled')
  assert.equal(cancel(db,token,id).state,'cancelled')
  release.resolve()
  assert.equal((await running).state,'cancelled')
  assert.equal((await submit(token,'x',req)).state,'cancelled')
  assert.equal(readTask(db,token,id).draft,undefined)
  assert.equal(db.prepare('SELECT count(*) n FROM drafts').get()?.n,0)
  assert.deepEqual(events(db,token,id,1).map(e=>e.step),['tickets','cancelled'])
  assert.throws(()=>record(db,id,'ready'),AlreadyEnded)
  assert.throws(()=>db.exec("UPDATE tasks_weekly SET state='running',stop_reason=NULL"),/已结束/)
})

test('049 重读只看游标之后，退出、越界与失败终态有单独判定',async t=>{
  const db=openTeam(':memory:')
  t.after(()=>db.close())
  const token=login(db,{handle:'author'}).token
  const submit=taskService(db,{mode:'fixed',invoke:async()=>{throw Error('本机不可用')}})
  await assert.rejects(submit(token,'k',req),/本机不可用/)
  const {id}=await submit(token,'k',req)
  assert.deepEqual(events(db,token,id,0).map(r=>r.step),['registered','tickets','failed'])
  assert.deepEqual(events(db,token,id,3),[])
  for(const cursor of [-1,1.5,4]) assert.throws(()=>events(db,token,id,cursor),InvalidRequest)
  assert.equal(cancel(db,token,id).state,'failed')
  logout(db,token)
  assert.throws(()=>events(db,token,id,0),LoginRequired)
})
