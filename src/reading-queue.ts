import type { DatabaseSync } from 'node:sqlite'
import { transaction } from './snapshot.ts'
import { claimReading,finishReading,initJobs,submitReading,readReading } from './reading.ts'
import { member } from './team.ts'
import { InvalidRequest,ReportDenied } from './errors.ts'

export const limit=2
export const leaseMs=6000
export type Lease={id:string,worker:string,attempt:number}
export class LostLease extends Error {}

export function initQueue(db:DatabaseSync) {
  initJobs(db)
  db.exec(`CREATE TABLE IF NOT EXISTS reading_queue(
    seq INTEGER PRIMARY KEY,job TEXT NOT NULL UNIQUE REFERENCES reading_jobs(id)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS reading_runs(
    job TEXT PRIMARY KEY REFERENCES reading_jobs(id),worker TEXT NOT NULL,
    started INTEGER NOT NULL,ended INTEGER,error TEXT
  ) STRICT;`)
  transaction(db,()=>{
    if(!db.prepare("PRAGMA table_info('reading_runs')").all().some(r=>r.name==='attempt')) {
      db.exec(`ALTER TABLE reading_runs ADD COLUMN attempt INTEGER NOT NULL DEFAULT 1;
        ALTER TABLE reading_runs ADD COLUMN beat INTEGER;
        ALTER TABLE reading_runs ADD COLUMN expires INTEGER;`)
      // 老库未结束的执行没有可证的到期时刻，不能当成已经失联。
    }
    db.exec(`CREATE TABLE IF NOT EXISTS reading_controls(
      job TEXT PRIMARY KEY REFERENCES reading_jobs(id),
      state TEXT NOT NULL CHECK(state IN ('retry','invalid','manual','cancelled','released')),
      due INTEGER,actor TEXT NOT NULL,changed INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS reading_decisions(
      seq INTEGER PRIMARY KEY,job TEXT NOT NULL REFERENCES reading_jobs(id),
      attempt INTEGER NOT NULL,event TEXT NOT NULL,actor TEXT NOT NULL,at INTEGER NOT NULL,due INTEGER
    ) STRICT;
    CREATE TABLE IF NOT EXISTS reading_history(
      job TEXT REFERENCES reading_jobs(id),attempt INTEGER,worker TEXT NOT NULL,started INTEGER NOT NULL,
      beat INTEGER,expires INTEGER,ended INTEGER NOT NULL,reason TEXT NOT NULL,
      PRIMARY KEY(job,attempt)
    ) STRICT;`)
  })
}

export function enqueue(db:DatabaseSync,token:string,request:unknown) {
  if(!request||typeof request!=='object'||Object.keys(request).join()!=='delivery'||
    !('delivery' in request)||typeof request.delivery!=='string') throw new InvalidRequest('仅接收收件编号')
  return transaction(db,()=>{
    const id=submitReading(db,token,request.delivery as string)
    db.prepare(`INSERT INTO reading_queue(job)
      SELECT id FROM reading_jobs WHERE id=? AND state='queued'
        AND NOT EXISTS(SELECT 1 FROM reading_controls c WHERE c.job=reading_jobs.id)
      ON CONFLICT(job) DO NOTHING`).run(id)
    return {id}
  })
}

export function readings(db:DatabaseSync,token:string) {
  return transaction(db,()=>{
    const {user}=member(db,token,'PAY')
    const ids=db.prepare('SELECT id FROM reading_jobs WHERE owner=? ORDER BY rowid DESC').all(user)
    return ids.flatMap(r=>{
      const id=String(r.id)
      let record
      try {record=readReading(db,token,id)}
      catch(e) {
        if(e instanceof ReportDenied) return []
        throw e
      }
      const run=db.prepare('SELECT error FROM reading_runs WHERE job=?').get(id)
      const control=db.prepare('SELECT state,due FROM reading_controls WHERE job=?').get(id)
      const history=db.prepare('SELECT event,attempt,at,due FROM reading_decisions WHERE job=? ORDER BY seq').all(id)
      const state=control&&control.state!=='released'?control.state:run?.error?'attention':record.state
      return [{...record,state,history}]
    })
  })
}

export function take(db:DatabaseSync,worker:string,duration=leaseMs,clock=Date.now) {
  if(!Number.isSafeInteger(duration)||duration<=0) throw Error('租期无效')
  const probe=clock()
  if(!db.prepare(`SELECT 1 FROM reading_queue q LEFT JOIN reading_controls c ON q.job=c.job WHERE coalesce(c.due,0)<=? UNION ALL
      SELECT 1 FROM reading_runs WHERE ended IS NULL AND expires<=? LIMIT 1`).get(probe,probe)) return
  return transaction(db,()=>{
    const now=clock()
    const expired=db.prepare(`SELECT job,worker,attempt FROM reading_runs WHERE ended IS NULL AND expires<=?
      ORDER BY expires,job LIMIT 1`).get(now)
    if(expired) {
      const id=String(expired.job)
      const attempt=Number(expired.attempt)+1
      const archive=db.prepare(`INSERT INTO reading_history SELECT job,attempt,worker,started,beat,expires,?,'expired'
        FROM reading_runs WHERE job=? AND attempt=? AND ended IS NULL AND expires<=?`)
        .run(now,id,attempt-1,now)
      const change=db.prepare(`UPDATE reading_jobs SET worker=? WHERE id=? AND state='working' AND worker=?`)
        .run(worker,id,String(expired.worker))
      const reset=db.prepare(`UPDATE reading_runs SET worker=?,attempt=?,started=?,beat=?,expires=?
        WHERE job=? AND attempt=? AND ended IS NULL AND expires<=?`)
        .run(worker,attempt,now,now,now+duration,id,attempt-1,now)
      if(!archive.changes||!change.changes||!reset.changes) throw Error('接管条件不符')
      return {id,worker,attempt}
    }
    const busy=db.prepare("SELECT count(*) n FROM reading_runs WHERE ended IS NULL").get()
    if(Number(busy?.n)>=limit) return
    const next=db.prepare(`SELECT q.job FROM reading_queue q LEFT JOIN reading_controls c ON q.job=c.job
      WHERE coalesce(c.due,0)<=? AND (c.state IS NULL OR c.state IN ('retry','released'))
      ORDER BY q.seq LIMIT 1`).get(now)
    if(!next) return
    const id=String(next.job)
    if(!claimReading(db,id,worker)) throw Error('队列和任务状态不一致')
    db.prepare('DELETE FROM reading_queue WHERE job=?').run(id)
    const attempt=Number(db.prepare('SELECT coalesce(max(attempt),0)+1 n FROM reading_history WHERE job=?').get(id)?.n)
    db.prepare("DELETE FROM reading_controls WHERE job=? AND state IN ('retry','released')").run(id)
    db.prepare('INSERT INTO reading_runs(job,worker,started,beat,expires,attempt) VALUES(?,?,?,?,?,?)')
      .run(id,worker,now,now,now+duration,attempt)
    return {id,worker,attempt}
  })
}

export function renew(db:DatabaseSync,job:Lease,duration=leaseMs,clock=Date.now) {
  if(!Number.isSafeInteger(duration)||duration<=0) throw Error('租期无效')
  return transaction(db,()=>{
    const now=clock()
    return db.prepare(`UPDATE reading_runs SET beat=?,expires=?
      WHERE job=? AND worker=? AND attempt=? AND ended IS NULL AND expires>? AND beat<=?`)
      .run(now,now+duration,job.id,job.worker,job.attempt,now,now).changes===1
  })
}

export function endRun(db:DatabaseSync,job:Lease,error:string|null,now:number) {
  const changed=db.prepare(`UPDATE reading_runs SET ended=?,error=?
    WHERE job=? AND worker=? AND attempt=? AND ended IS NULL AND expires>? AND beat<=?`)
    .run(now,error,job.id,job.worker,job.attempt,now,now)
  if(!changed.changes) throw new LostLease('本次执行权已失效')
}

export function settle(db:DatabaseSync,job:Lease,body:string,clock=Date.now) {
  return transaction(db,()=>{
    endRun(db,job,null,clock())
    return finishReading(db,job.id,job.worker,body)
  })
}
