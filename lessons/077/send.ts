import type { DatabaseSync } from 'node:sqlite'
import { transaction } from '../../src/snapshot.ts'
import { member } from '../../src/team.ts'
import { inspect,deliver,recipients } from '../../src/sharing.ts'
import { ReportDenied } from '../../src/errors.ts'
import { status } from '../../src/workflow.ts'

// 对照实验只设一个消费者，每次由已登录的原作者启动。执行不跨越异步调用。
export function initSends(db:DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS send_queue(
    seq INTEGER PRIMARY KEY,owner TEXT NOT NULL,task TEXT NOT NULL,version INTEGER NOT NULL,
    digest TEXT NOT NULL,audience TEXT NOT NULL,approval TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,receipt TEXT REFERENCES deliveries(id),
    UNIQUE(task,version,audience)
  ) STRICT;`)
}

function approved(db:DatabaseSync,token:string,task:string,version:number,digest:string,audience:string) {
  const decision=inspect(db,token,task,version)
  const current=status(db,task)
  if(decision.action!=='confirm'||!decision.approval||current?.stage!=='approved'||
     decision.approval!==current.approval||decision.digest!==digest||audience!==JSON.stringify(recipients))
    throw new ReportDenied()
  return decision.approval
}

type Send={digest:string,recipients:readonly string[],confirm:boolean}
export function schedule(db:DatabaseSync,token:string,task:string,version:number,input:Send) {
  return transaction(db,()=>{
    const {user}=member(db,token,'PAY')
    if(input.confirm!==true) throw new ReportDenied()
    const audience=JSON.stringify(input.recipients)
    const approval=approved(db,token,task,version,input.digest,audience)
    db.prepare(`INSERT INTO send_queue(owner,task,version,digest,audience,approval) VALUES(?,?,?,?,?,?)
      ON CONFLICT(task,version,audience) DO NOTHING`).run(user,task,version,input.digest,audience,approval)
    const row=db.prepare(`SELECT seq FROM send_queue WHERE owner=? AND task=? AND version=?
      AND digest=? AND audience=? AND approval=?`).get(user,task,version,input.digest,audience,approval)
    if(!row) throw new ReportDenied()
    return Number(row.seq)
  })
}

// 用测试钩子暂停在业务提交和队列确认之间。
export function runNext(db:DatabaseSync,token:string,afterCommit=()=>{}) {
  if(db.isTransaction) throw Error('两次提交需要独立事务')
  const job=transaction(db,()=>{
    const {user}=member(db,token,'PAY')
    const row=db.prepare('SELECT * FROM send_queue WHERE owner=? AND receipt IS NULL ORDER BY seq LIMIT 1').get(user)
    if(!row) return
    db.prepare('UPDATE send_queue SET attempts=attempts+1 WHERE seq=?').run(row.seq!)
    return row
  })
  if(!job) return
  const task=String(job.task),version=Number(job.version),digest=String(job.digest)
  const result=transaction(db,()=>{
    if(approved(db,token,task,version,digest,String(job.audience))!==job.approval) throw new ReportDenied()
    return deliver(db,token,task,{digest,confirm:true,recipients},version)
  })
  afterCommit()
  const ack=db.prepare('UPDATE send_queue SET receipt=? WHERE seq=? AND receipt IS NULL')
    .run(result.id!,job.seq!)
  if(!ack.changes) throw Error('队列确认冲突，请查业务回执')
  return result
}
