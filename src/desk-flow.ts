import type { DatabaseSync } from 'node:sqlite'
import { member,MissingTask } from './team.ts'
import { InvalidRequest,ReportDenied } from './errors.ts'
import { currentVersion,recipients } from './approval.ts'
import { readForReview,reviewer } from './review.ts'
import { transaction } from './snapshot.ts'
import { advance,status,type Event } from './workflow.ts'
import { VersionConflict } from './wording.ts'

function view(db:DatabaseSync,token:string,task:string) {
  const {user}=member(db,token,'PAY')
  const row=status(db,task)
  const version=currentVersion(db,task)
  if(!version) throw new MissingTask()
  const {item,digest,view}=readForReview(db,token,task,version)
  const owner=user===item.author
  if(!owner) {
    if(!row || !db.prepare('SELECT 1 FROM assignments WHERE id=? AND assignee=? AND revision=?')
      .get(row.assignment,user,reviewer(db,user))) throw new ReportDenied()
  }
  if(row && (version!==row.version || digest!==row.digest)) throw new VersionConflict()
  const last=db.prepare(`SELECT result FROM review_event
    WHERE task=? AND json_extract(result,'$.stage')='returned' ORDER BY rowid DESC LIMIT 1`).get(task)
  const reason=last?JSON.parse(String(last.result)).reason:null
  const stage=row?.stage??'generated'
  return {task,version,digest,owner,view,stage,reason,recipients,comment:row?.comment,
    required:stage==='returned'?'项目纪要 MIN 中的交付约定':null,approval:row?.approval}
}

export function detail(db:DatabaseSync,token:string,task:string) {
  return transaction(db,()=>view(db,token,task))
}

export function queue(db:DatabaseSync,token:string) {
  return transaction(db,()=>{
    const {user}=member(db,token,'PAY')
    const rows=db.prepare(`SELECT f.task FROM review_flow f
      JOIN tasks_weekly t ON f.task=t.id JOIN assignments a ON a.id=f.assignment
      WHERE t.project='PAY' AND (t.user=? OR a.assignee=?) ORDER BY f.rowid DESC`).all(user,user)
    return rows.flatMap(r=>{
      try {
        const {task,stage,reason,required,version}=view(db,token,String(r.task))
        return [{task,stage,reason,required,version}]
      } catch(e) {
        if(e instanceof ReportDenied) return []
        throw e
      }
    })
  })
}

export function decide(db:DatabaseSync,token:string,task:string,input:unknown,clock=Date.now) {
  if(!input || typeof input!=='object' || !('action' in input) || typeof input.action!=='string')
    throw new InvalidRequest('缺少审核事件')
  const extra=input.action==='return'?['reason']:input.action==='supply'?['document']:
    input.action==='approve'?['confirm','recipients']:[]
  if(Object.keys(input).sort().join()!==['id','action','digest','version',...extra].sort().join())
    throw new InvalidRequest('事件参数错误')
  return transaction(db,()=>{
    const result=advance(db,token,task,input as Event,clock)
    // 操作回执指向当时的决定。界面使用独立读取的当前状态。
    return {result,current:view(db,token,task)}
  })
}

// 工作台恢复待审项时再次通过原业务权限，不能把整张等待表直接返回客户端。
export function waitingForReview(db:DatabaseSync,token:string,clock=Date.now) {
  return transaction(db,()=>{
    const now=clock()
    return queue(db,token).flatMap(({task,stage,version})=>{
      if(stage!=='pending'&&stage!=='resubmitted') return []
      const flow=status(db,task)!
      const row=db.prepare(`SELECT since FROM approval_waits
        WHERE task=? AND version=? AND digest=? AND assignment=? AND reason=? AND outcome IS NULL`)
        .get(task,version,flow.digest,flow.assignment,stage)
      if(!row||typeof row.since==='number'&&row.since>now) throw new VersionConflict()
      return [{task,version,stage,since:row.since,elapsed:row.since===null?null:now-Number(row.since)}]
    })
  })
}
