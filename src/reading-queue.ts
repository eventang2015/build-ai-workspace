import type { DatabaseSync } from 'node:sqlite'
import { transaction } from './snapshot.ts'
import { claimReading,finishReading,initJobs,submitReading,readReading } from './reading.ts'
import { member } from './team.ts'
import { InvalidRequest,ReportDenied } from './errors.ts'

export const limit=2

export function initQueue(db:DatabaseSync) {
  initJobs(db)
  db.exec(`CREATE TABLE IF NOT EXISTS reading_queue(
    seq INTEGER PRIMARY KEY,job TEXT NOT NULL UNIQUE REFERENCES reading_jobs(id)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS reading_runs(
    job TEXT PRIMARY KEY REFERENCES reading_jobs(id),worker TEXT NOT NULL,
    started INTEGER NOT NULL,ended INTEGER,error TEXT
  ) STRICT;`)
}

export function enqueue(db:DatabaseSync,token:string,request:unknown) {
  if(!request||typeof request!=='object'||Object.keys(request).join()!=='delivery'||
    !('delivery' in request)||typeof request.delivery!=='string') throw new InvalidRequest('仅接收收件编号')
  return transaction(db,()=>{
    const id=submitReading(db,token,request.delivery as string)
    db.prepare(`INSERT INTO reading_queue(job)
      SELECT id FROM reading_jobs WHERE id=? AND state='queued'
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
      return [{...record,state:run?.error?'attention':record.state}]
    })
  })
}

export function take(db:DatabaseSync,worker:string) {
  if(!db.prepare('SELECT 1 FROM reading_queue LIMIT 1').get()) return
  return transaction(db,()=>{
    const busy=db.prepare("SELECT count(*) n FROM reading_runs WHERE ended IS NULL").get()
    if(Number(busy?.n)>=limit) return
    const next=db.prepare('SELECT job FROM reading_queue ORDER BY seq LIMIT 1').get()
    if(!next) return
    const id=String(next.job)
    if(!claimReading(db,id,worker)) throw Error('队列和任务状态不一致')
    db.prepare('DELETE FROM reading_queue WHERE job=?').run(id)
    db.prepare('INSERT INTO reading_runs(job,worker,started) VALUES(?,?,?)').run(id,worker,Date.now())
    return {id,worker}
  })
}

export function settle(db:DatabaseSync,job:{id:string,worker:string},body:string) {
  return transaction(db,()=>{
    const receipt=finishReading(db,job.id,job.worker,body)
    if(!db.prepare('UPDATE reading_runs SET ended=? WHERE job=? AND worker=? AND ended IS NULL')
        .run(Date.now(),job.id,job.worker).changes) throw Error('执行记录不匹配')
    return receipt
  })
}
