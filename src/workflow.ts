import type { DatabaseSync } from 'node:sqlite'
import { transaction } from './snapshot.ts'
import { original } from './selection.ts'
import { insertEdition,openEdition,type Edition } from './editions.ts'
import { blocks,VersionConflict } from './wording.ts'
import { member,KeyConflict } from './team.ts'
import { ReportDenied,InvalidRequest } from './errors.ts'
import { assign,comment,readForReview,reviewer } from './review.ts'
import { approve,currentVersion,recipients } from './approval.ts'
import { move,type Stage,type Action } from './workflow-state.ts'

export type Flow={
  task:string,version:number,digest:string,stage:Stage,comment:string,
  assignment:string,reason:string|null,approval:string|null
}

type Base={id:string,version:number,digest:string}
export type Event=Base&(
  {action:'submit'|'cancel'} |
  {action:'return',reason:string} |
  {action:'supply',document:'MIN'} |
  {action:'approve',confirm:true,recipients:readonly string[]}
)

export function status(db:DatabaseSync,task:string) {
  return db.prepare('SELECT * FROM review_flow WHERE task=?').get(task) as Flow|undefined
}

// 本课只补一项事先约定的证据。原句只证明交付约定，不能推出延期原因。
export function findMinute(db:DatabaseSync,token:string,document:string) {
  if(document!=='MIN') throw new InvalidRequest('预期补入项目纪要')
  const scope=member(db,token,'PAY')
  const {pages,file,version}=original(db,scope,document)
  const text='PAY-103。测试组须在12月22日前提供脱敏回调样本。'
  const match=pages.find(p=>p.body.split(/\r?\n/).some(line=>line.trim()===text))
  if(!match) throw new InvalidRequest('缺少约定原文')
  return {text,ref:{id:document,version,locator:file+' 第 '+match.page+' 页'}}
}

function supplement(db:DatabaseSync,token:string,old:Edition,document:string) {
  const fact=findMinute(db,token,document)
  const item=structuredClone(old)
  const risk=blocks(item).get('risk')
  const section=item.sections.find(s=>s===risk)
  if(!section || section.facts.some(f=>f.ref.id===document)) throw new InvalidRequest('没有可补入的纪要')
  section.facts.push(fact)
  item.version++
  insertEdition(db,item)
  return openEdition(db,token,item.task,item.version)
}

function validate(input:Event) {
  const action:Action=input.action
  if(!['submit','cancel','return','approve','supply'].includes(action) ||
     typeof input.id!=='string' || !/^[a-zA-Z0-9_-]{1,96}$/.test(input.id) ||
     !Number.isSafeInteger(input.version) || typeof input.digest!=='string')
    throw new InvalidRequest('事件格式无效')
  if(input.action==='return' && (typeof input.reason!=='string' || !input.reason.trim() || input.reason.length>200))
    throw new InvalidRequest('请填写退回原因')
  if(input.action==='approve' && (input.confirm!==true || JSON.stringify(input.recipients)!==JSON.stringify(recipients)))
    throw new InvalidRequest('请明确确认接收人')
}

export function advance(db:DatabaseSync,token:string,task:string,input:Event,clock=Date.now) {
  return transaction(db,()=>{
    validate(input)
    const {user}=member(db,token,'PAY')
    const prior=status(db,task)
    const before=readForReview(db,token,task,input.version)
    const reviewing=input.action==='return' || input.action==='approve'
    if(reviewing===(user===before.item.author)) throw new ReportDenied()
    if(reviewing) {
      const revision=reviewer(db,user)
      if(!prior || !db.prepare('SELECT 1 FROM assignments WHERE comment=? AND assignee=? AND revision=? AND id=?')
        .get(prior.comment,user,revision,prior.assignment)) throw new ReportDenied()
    }
    const request=JSON.stringify(input,Object.keys(input).sort())
    const seen=db.prepare('SELECT actor,request,result FROM review_event WHERE task=? AND operation=?').get(task,input.id)
    if(seen) {
      if(seen.actor!==user || seen.request!==request) throw new KeyConflict()
      const result=JSON.parse(String(seen.result)) as Flow
      readForReview(db,token,task,result.version)
      return result
    }
    if(before.digest!==input.digest || input.version!==currentVersion(db,task) ||
      (prior && (prior.digest!==input.digest || prior.version!==input.version))) throw new VersionConflict()
    const from=prior?.stage??'generated'
    const stage=move(from,input.action)
    let anchor=prior?.comment,assignment=prior?.assignment
    let approval=null,reason=null
    let version=input.version,digest=input.digest
    if(input.action==='submit'||input.action==='supply') {
      if(input.action==='supply') {
        const saved=supplement(db,token,before.item,input.document)
        version=saved.item.version
        digest=saved.digest
      }
      const body=input.action==='submit'?'请核对风险依据':'已补入项目纪要，请重新核对'
      anchor=comment(db,token,task,version,{block:'risk',body}).id
      assignment=String(assign(db,token,anchor,'陈').id)
    }
    if(!anchor||!assignment) throw new InvalidRequest('缺少转交记录')
    if(input.action==='return') reason=input.reason
    if(input.action==='approve') {
      approval=String(approve(db,token,anchor,{
        assignment,confirm:input.confirm,digest,recipients:input.recipients
      }).id)
    }
    const result:Flow={task,version,digest,stage,comment:anchor,assignment,reason,approval}
    db.prepare(`INSERT INTO review_flow VALUES(?,?,?,?,?,?,?,?)
      ON CONFLICT(task) DO UPDATE SET version=excluded.version,digest=excluded.digest,
      stage=excluded.stage,comment=excluded.comment,assignment=excluded.assignment,reason=excluded.reason,approval=excluded.approval`)
      .run(task,version,digest,stage,anchor,assignment,reason,approval)
    const now=clock()
    if(stage==='pending'||stage==='resubmitted') {
      db.prepare('INSERT INTO approval_waits(task,version,digest,assignment,reason,since) VALUES(?,?,?,?,?,?)')
        .run(task,version,digest,assignment,stage,now)
    } else if(prior?.stage==='pending'||prior?.stage==='resubmitted') {
      const closed=db.prepare(`UPDATE approval_waits SET resolved=?,outcome=?
        WHERE task=? AND version=? AND digest=? AND assignment=? AND reason=? AND resolved IS NULL`)
        .run(now,stage,task,version,digest,assignment,prior.stage)
      if(!closed.changes) throw new VersionConflict()
    }
    db.prepare('INSERT INTO review_event VALUES(?,?,?,?,?,?)')
      .run(task,input.id,user,request,from,JSON.stringify(result))
    return result
  })
}
