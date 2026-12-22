import type { DatabaseSync } from 'node:sqlite'
import { createHash,randomUUID } from 'node:crypto'
import { transaction } from './snapshot.ts'
import { member,MissingTask } from './team.ts'
import { receivedBy } from './sharing.ts'
import { InvalidRequest } from './errors.ts'

export function initJobs(db:DatabaseSync) {
  db.exec(`PRAGMA busy_timeout=5000;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS reading_jobs(
      id TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES accounts(user),
      delivery TEXT NOT NULL REFERENCES deliveries(id),origin TEXT NOT NULL,
      state TEXT NOT NULL CHECK(state IN ('queued','working','complete')),worker TEXT,
      UNIQUE(owner,delivery)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS reading_results(
      job TEXT PRIMARY KEY REFERENCES reading_jobs(id),body TEXT NOT NULL,digest TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS reading_receipts(
      job TEXT PRIMARY KEY REFERENCES reading_results(job),receipt TEXT NOT NULL UNIQUE,created INTEGER NOT NULL
    ) STRICT;`)
}

export function submitReading(db:DatabaseSync,token:string,delivery:string) {
  if(typeof delivery!=='string'||!delivery||delivery.length>80) throw new InvalidRequest('请提供收件编号')
  return transaction(db,()=>{
    const {user}=member(db,token,'PAY')
    const {digest}=receivedBy(db,user,delivery)
    db.prepare(`INSERT INTO reading_jobs(id,owner,delivery,origin,state) VALUES(?,?,?,?,'queued')
      ON CONFLICT(owner,delivery) DO NOTHING`).run(randomUUID(),user,delivery,String(digest))
    const row=db.prepare('SELECT id,origin FROM reading_jobs WHERE owner=? AND delivery=?').get(user,delivery)!
    if(row.origin!==digest) throw Error('输入周报已变化')
    return String(row.id)
  })
}

export function claimReading(db:DatabaseSync,id:string,worker:string) {
  return transaction(db,()=>db.prepare(`UPDATE reading_jobs SET state='working',worker=?
    WHERE id=? AND state='queued' RETURNING id`).get(worker,id)!==undefined)
}

function input(db:DatabaseSync,id:string) {
  const row=db.prepare('SELECT owner,delivery,origin FROM reading_jobs WHERE id=?').get(id)
  if(!row) throw new MissingTask()
  const {digest,view}=receivedBy(db,String(row.owner),String(row.delivery))
  if(digest!==row.origin) throw Error('输入周报已变化')
  return {owner:String(row.owner),view}
}

export function composeReading(db:DatabaseSync,id:string) {
  return transaction(db,()=>{
    const {owner,view}=input(db,id)
    return [view.title+' · '+owner+'的阅读版',view.byline,
      ...view.blocks.flatMap(block=>['',block.title,...block.lines]),'','依据',...view.references].join('\n')
  })
}

const checksum=(body:string)=>createHash('sha256').update(body).digest('hex')
export function finishReading(db:DatabaseSync,id:string,worker:string,body:string,afterWrite?:()=>void) {
  return transaction(db,()=>{
    const updated=db.prepare(`UPDATE reading_jobs SET state='complete'
      WHERE id=? AND worker=? AND state='working'`).run(id,worker)
    if(!updated.changes) throw Error('没有执行权')
    if(body!==composeReading(db,id)) throw Error('阅读版与原周报不符')
    db.prepare('INSERT INTO reading_results VALUES(?,?,?)').run(id,body,checksum(body))
    afterWrite?.()
    const receipt=randomUUID()
    db.prepare('INSERT INTO reading_receipts VALUES(?,?,?)').run(id,receipt,Date.now())
    return receipt
  })
}

export function readReading(db:DatabaseSync,token:string,id:string) {
  return transaction(db,()=>{
    const {user}=member(db,token,'PAY')
    const row=db.prepare(`SELECT j.state,x.body,x.digest,r.receipt FROM reading_jobs j
      LEFT JOIN reading_results x ON x.job=j.id LEFT JOIN reading_receipts r ON r.job=j.id
      WHERE j.owner=? AND j.id=?`).get(user,id)
    if(!row) throw new MissingTask()
    const original=composeReading(db,id)
    if(row.state!=='complete') return {id,state:row.state}
    if(row.body!==original||row.digest!==checksum(original)||!row.receipt) throw Error('成果核验失败')
    return {id,state:row.state,body:original,receipt:row.receipt}
  })
}
