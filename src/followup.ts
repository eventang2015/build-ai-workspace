import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { transaction } from './snapshot.ts'
import { member } from './team.ts'
import { readForReview } from './review.ts'
import { effective } from './approval.ts'
import { ReportDenied,InvalidRequest } from './errors.ts'
import { VersionConflict } from './wording.ts'
import { status } from './workflow.ts'

const title='跟进 PAY-103 脱敏回调样本'
type Order={operation:string,task:string,version:number,digest:string,approval:string,target:string,
  title:string,approver:string|null,state:'proposed'|'approved'|'sending'|'manual'|'done',
  ticket:string|null,receipt:string|null}
export class Uncertain extends Error {}
type Gateway=(operation:string,body?:{target:string,title:string})=>Promise<unknown>

export function initFollowups(db:DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS followup_orders(
    operation TEXT PRIMARY KEY,task TEXT NOT NULL,version INTEGER NOT NULL,digest TEXT NOT NULL,
    approval TEXT NOT NULL REFERENCES approvals(id),target TEXT NOT NULL,title TEXT NOT NULL,
    approver TEXT,state TEXT NOT NULL,ticket TEXT,receipt TEXT,
    FOREIGN KEY(task,version) REFERENCES editions(task,version)
  ) STRICT;
  CREATE INDEX IF NOT EXISTS followup_task ON followup_orders(task);
  CREATE UNIQUE INDEX IF NOT EXISTS sent_once ON followup_orders(task)
    WHERE state IN ('sending','manual','done');`)
}

function context(db:DatabaseSync,token:string,task:string) {
  const {user}=member(db,token,'PAY')
  const flow=status(db,task)
  if(flow?.stage!=='approved') throw new ReportDenied()
  const {item,digest}=readForReview(db,token,task,flow.version)
  const approval=effective(db,item,digest)
  if(!approval||approval!==flow.approval||digest!==flow.digest) throw new ReportDenied()
  const actor=db.prepare('SELECT actor FROM approvals WHERE id=?').get(approval)!.actor
  if(user!==item.author&&user!==actor) throw new ReportDenied()
  const order=db.prepare('SELECT * FROM followup_orders WHERE task=? ORDER BY rowid DESC LIMIT 1')
    .get(task) as Order|undefined
  return {user,owner:item.author===user,version:item.version,digest,approval,order}
}

export function followup(db:DatabaseSync,token:string,task:string) {
  return transaction(db,()=>{
    const {owner,version,digest,approval,order}=context(db,token,task)
    return {owner,version,digest,approval,title,order:order??null}
  })
}

function accept(db:DatabaseSync,token:string,task:string,input:unknown) {
  if(!input||typeof input!=='object'||
    Object.keys(input).sort().join()!=='action,approval,confirm,digest,operation,target,title,version')
    throw new InvalidRequest('请核对操作字段')
  const x=input as Record<string,unknown>
  const {owner,order,version,digest,approval,user}=context(db,token,task)
  if(x.confirm!==true||x.version!==version||x.digest!==digest||x.approval!==approval||x.title!==title||
     x.operation!==(order?.operation??null)||(x.target!=='PAY'&&x.target!=='PAY-QA')) throw new VersionConflict()
  if(x.action==='propose') {
    if(!owner) throw new ReportDenied()
    if(order&&['sending','manual','done'].includes(order.state)) throw new VersionConflict()
    if(order?.target===x.target&&order.approval===approval) return
    db.prepare(`INSERT INTO followup_orders VALUES(?,?,?,?,?,?,?,NULL,'proposed',NULL,NULL)`)
      .run(randomUUID(),task,version,digest,approval,x.target,title)
    return
  }
  if(!order||order.target!==x.target||order.title!==title||order.version!==version||
      order.approval!==approval||order.digest!==digest) throw new VersionConflict()
  if(x.action==='approve') {
    if(owner||!['proposed','approved'].includes(order.state)) throw new ReportDenied()
    db.prepare("UPDATE followup_orders SET state='approved',approver=? WHERE operation=?").run(user,order.operation)
    return
  }
  if(!owner||!order.approver||order.state==='proposed') throw new ReportDenied()
  if(x.action==='check'&&['sending','manual'].includes(order.state)) return {order,write:false}
  if(x.action!=='create') throw new InvalidRequest('请核对当前操作')
  // 再次点击只会读取现状。进入不确定状态以后，只允许显式查询。
  if(order.state!=='approved') return
  db.prepare("UPDATE followup_orders SET state='sending' WHERE operation=?").run(order.operation)
  return {order,write:true}
}

function matches(row:unknown,order:Order):row is {ticket:string,receipt:string} {
  if(!row||typeof row!=='object') return false
  const r=row as Record<string,unknown>
  return r.operation===order.operation&&r.target===order.target&&r.title===order.title&&
    typeof r.ticket==='string'&&r.ticket.startsWith(order.target+'-F')&&
    /^[1-9][0-9]*$/.test(r.ticket.slice(order.target.length+2))&&
    typeof r.receipt==='string'&&/^[a-f0-9-]{36}$/.test(r.receipt)
}

export async function act(db:DatabaseSync,token:string,task:string,input:unknown,request:Gateway) {
  const plan=transaction(db,()=>accept(db,token,task,input))
  if(plan) {
    const {order,write}=plan
    let row:unknown
    try {
      row=await request(order.operation,write?{target:order.target,title:order.title}:undefined)
    } catch(error) {
      if(!(error instanceof Uncertain)) throw error
      // 请求在接收端提交后也可能报错。只查原操作，禁止再发 POST。
      if(write) {
        try {row=await request(order.operation)}
        catch(error) {
          if(!(error instanceof Uncertain)) throw error
          row=null
        }
      }
    }
    if(matches(row,order)) {
      db.prepare(`UPDATE followup_orders SET state='done',ticket=?,receipt=?
        WHERE operation=? AND state IN ('sending','manual')`).run(row.ticket,row.receipt,order.operation)
    } else {
      db.prepare("UPDATE followup_orders SET state='manual' WHERE operation=? AND state='sending'").run(order.operation)
    }
  }
  return followup(db,token,task)
}
