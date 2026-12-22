import { step,type Dispatch } from './steps.ts'
import type { DatabaseSync } from 'node:sqlite'
import { createReports, identifiers, InvalidRequest, parseReport, ReportDenied, type Engine } from './application.ts'
import { transaction, openSnapshot, businessFacts } from './snapshot.ts'
import { selected } from './selection.ts'
import type { Encode } from './revisions.ts'
import { inventory } from './coverage.ts'
import { record, AlreadyEnded } from './progress.ts'
import { member, sessionDigest, sessionUser, KeyConflict, MissingTask } from './team.ts'
import type { Subject } from './preferences.ts'

type Draft=Awaited<ReturnType<ReturnType<typeof createReports>>>

function bindings(db:DatabaseSync,scope:Subject,ids?:string[]) {
  const {sources}=ids?businessFacts(db,scope):openSnapshot(db,scope,'C51')
  const docs=ids?selected(db,scope,ids):inventory(db,scope)
  return [...sources,...docs].map(({id,version})=>({id,version}))
}

export function readTask(db:DatabaseSync,token:string,id:string) {
  return transaction(db,()=>{
    const user=sessionUser(db,token)
    const task=db.prepare('SELECT project,state,stop_reason FROM tasks_weekly WHERE id=? AND user=?').get(id,user)
    if(!task) throw new MissingTask()
    const project=String(task.project)
    member(db,token,project)
    const state=String(task.stop_reason??task.state)
    if(state!=='ready') return {id,project,state}
    const row=db.prepare('SELECT bindings FROM drafts WHERE task=?').get(id)
    if(!row) throw Error('已完成任务缺少私稿')
    const allowed=db.prepare(`SELECT 1 FROM evidence_access
      WHERE project=? AND user=? AND source=? AND version=? AND allowed=1`)
    for(const r of JSON.parse(String(row.bindings))) {
      if(!allowed.get(project,user,r.id,r.version)) throw new ReportDenied('私稿依据已失效')
    }
    const draft=JSON.parse(String(db.prepare('SELECT body FROM drafts WHERE task=?').get(id)!.body)) as Draft
    return {id,project,state,draft}
  })
}

export function taskService(db:DatabaseSync,engine:Engine,encode?:Encode,dispatch?:Dispatch) {
  return async function submit(token:string,key:string,input:unknown,background?:(work:Promise<unknown>)=>void,check?:()=>void) {
    const request=parseReport(input,!!encode)
    if(typeof key!=='string' || !/^[a-zA-Z0-9_-]{1,96}$/.test(key)) throw new InvalidRequest('请提供请求键')
    const {project}=request
    const params=JSON.stringify({mode:engine.mode,...request})
    const ids=identifiers()
    const claim=transaction(db,()=>{
      const scope=member(db,token,project)
      const result=db.prepare(`INSERT INTO tasks_weekly(id,user,project,request_key,params,created,state,control_digest)
        VALUES(?,?,?,?,?,?,'running',?)
        ON CONFLICT(user,project,request_key) DO NOTHING`)
        .run(ids.taskId,scope.user,project,key,params,Date.now(),sessionDigest(token))
      if(result.changes===1) {
        record(db,ids.taskId,'registered')
        return {owner:true,scope,bound:bindings(db,scope,request.documents)} as const
      }
      const row=db.prepare(`SELECT id,params FROM tasks_weekly
        WHERE user=? AND project=? AND request_key=?`).get(scope.user,project,key)!
      if(row.params!==params) throw new KeyConflict()
      return {owner:false,id:String(row.id)} as const
    })
    if(!claim.owner) return readTask(db,token,claim.id)

    const execute=async()=>{
      // 登记已提交。仅首次持有任务的请求执行生成，模型等待期间没有写事务。
      try {
        const authorize=()=>{
          member(db,token,project)
          if(db.prepare("SELECT state FROM tasks_weekly WHERE id=?").get(ids.taskId)?.state!=='running')
            throw new AlreadyEnded()
          if(JSON.stringify(bindings(db,claim.scope,request.documents))!==JSON.stringify(claim.bound))
            throw new ReportDenied('资料已变化')
          check?.()
        }
        const invoke=engine.route?.(ids.taskId,'weekly',authorize)??engine.invoke
        const generate=createReports(db,{mode:engine.mode,invoke:async (...args)=>{
          authorize()
          return step('model',()=>invoke(...args))
        }},encode,step=>record(db,ids.taskId,step))
        const draft=await generate(claim.scope,request,ids)
        transaction(db,()=>{
          member(db,token,project)
          if(JSON.stringify(bindings(db,claim.scope,request.documents))!==JSON.stringify(claim.bound))
            throw new ReportDenied('资料已变化')
          check?.()
          const done=db.prepare("UPDATE tasks_weekly SET state='ready' WHERE id=? AND state='running'")
            .run(ids.taskId)
          if(done.changes!==1) throw new AlreadyEnded()
          db.prepare('INSERT INTO drafts VALUES(?,?,?,?)')
            .run(ids.draftId,ids.taskId,JSON.stringify(draft),JSON.stringify(claim.bound))
          record(db,ids.taskId,'ready')
        })
      } catch(error) {
        const failed=transaction(db,()=>{
          const x=db.prepare("UPDATE tasks_weekly SET state='failed' WHERE id=? AND state='running'").run(ids.taskId)
          if(x.changes) record(db,ids.taskId,'failed')
          return x.changes
        })
        if(failed || !(error instanceof AlreadyEnded)) throw error
      }
      return readTask(db,token,ids.taskId)
    }
    const work=dispatch?dispatch(ids.taskId,execute):execute()
    if(!background) return work
    background(work)
    return readTask(db,token,ids.taskId)
  }
}
