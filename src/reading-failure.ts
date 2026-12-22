import type { DatabaseSync } from 'node:sqlite'
import { transaction } from './snapshot.ts'
import { member } from './team.ts'
import { readReading } from './reading.ts'
import { endRun,type Lease } from './reading-queue.ts'
import { InvalidRequest } from './errors.ts'

export const cap=3
export class TemporaryTimeout extends Error {}
type Mark='retry'|'invalid'|'manual'|'cancelled'|'released'

function mark(db:DatabaseSync,id:string,attempt:number,state:Mark,actor:string,now:number,due:number|null=null) {
  db.prepare(`INSERT INTO reading_controls VALUES(?,?,?,?,?) ON CONFLICT(job) DO UPDATE SET
    state=excluded.state,due=excluded.due,actor=excluded.actor,changed=excluded.changed`)
    .run(id,state,due,actor,now)
  db.prepare('INSERT INTO reading_decisions(job,attempt,event,actor,at,due) VALUES(?,?,?,?,?,?)')
    .run(id,attempt,state,actor,now,due)
}

function requeue(db:DatabaseSync,id:string) {
  const archived=db.prepare(`INSERT INTO reading_history SELECT job,attempt,worker,started,beat,expires,ended,error
    FROM reading_runs WHERE job=? AND ended IS NOT NULL AND error IS NOT NULL`).run(id)
  const changed=db.prepare(`UPDATE reading_jobs SET state='queued',worker=NULL
    WHERE id=? AND state='working' AND NOT EXISTS(SELECT 1 FROM reading_results WHERE job=?)`).run(id,id)
  if(!archived.changes||!changed.changes) throw Error('不能重新派发')
  db.prepare('DELETE FROM reading_runs WHERE job=?').run(id)
  db.prepare('INSERT INTO reading_queue(job) VALUES(?)').run(id)
}

export function recordFailure(db:DatabaseSync,job:Lease,error:unknown,clock=Date.now) {
  return transaction(db,()=>{
    const now=clock()
    const code=error instanceof TemporaryTimeout?'timeout':error instanceof InvalidRequest?'invalid':'unknown'
    endRun(db,job,code,now)
    if(code==='timeout'&&job.attempt<cap) {
      const due=now+500*2**(job.attempt-1)
      requeue(db,job.id)
      mark(db,job.id,job.attempt,'retry','scheduler',now,due)
      return 'retry'
    }
    const state=code==='invalid'?'invalid':'manual'
    mark(db,job.id,job.attempt,state,'scheduler',now)
    return state
  })
}

export function releaseHeld(db:DatabaseSync,id:string) {
  return transaction(db,()=>{
    const row=db.prepare(`SELECT attempt FROM reading_controls JOIN reading_runs USING(job)
      WHERE job=? AND state='manual' AND ended IS NOT NULL`).get(id)
    if(!row) throw new InvalidRequest('没有待接管的失败任务')
    requeue(db,id)
    mark(db,id,Number(row.attempt),'released','operator',Date.now())
  })
}

function cancel(db:DatabaseSync,id:string,actor:string) {
  const now=Date.now()
  const entry=db.prepare(`SELECT j.state,c.state AS decision,r.attempt FROM reading_jobs j
    LEFT JOIN reading_controls c ON c.job=j.id LEFT JOIN reading_runs r ON r.job=j.id
    WHERE j.id=?`).get(id)
  if(entry?.decision==='cancelled') return {cancelled:true}
  if(!entry||entry.state==='complete'||entry.decision==='invalid'||entry.decision==='manual')
    throw new InvalidRequest('当前状态不能取消')
  db.prepare('DELETE FROM reading_queue WHERE job=?').run(id)
  db.prepare("UPDATE reading_runs SET ended=?,error='cancelled' WHERE job=? AND ended IS NULL").run(now,id)
  const last=db.prepare('SELECT coalesce(max(attempt),0) n FROM reading_history WHERE job=?').get(id)
  mark(db,id,Number(entry.attempt??last?.n),'cancelled',actor,now)
  return {cancelled:true}
}

export function cancelMine(db:DatabaseSync,token:string,id:string) {
  return transaction(db,()=>{
    const {user}=member(db,token,'PAY')
    readReading(db,token,id)
    return cancel(db,id,user)
  })
}

// 唯有本机管理脚本可以直接持有此练习库连接。HTTP 入口不能指定管理员。
export function cancelByOperator(db:DatabaseSync,id:string) {
  return transaction(db,()=>cancel(db,id,'operator'))
}
