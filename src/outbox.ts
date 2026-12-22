import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { transaction } from './snapshot.ts'
import { member,MissingTask,KeyConflict } from './team.ts'
import { ReportDenied } from './errors.ts'

export type Notice={id:string,delivery:string,revision:number,kind:'published'|'withdrawn'}

export function initOutbox(db:DatabaseSync) {
  transaction(db,()=>{
    const migrating=!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='delivery_links'").get()
    db.exec(`CREATE TABLE IF NOT EXISTS delivery_links(
      delivery TEXT PRIMARY KEY REFERENCES deliveries(id),revision INTEGER NOT NULL CHECK(revision IN (1,2))
    ) STRICT;
    CREATE TABLE IF NOT EXISTS delivery_outbox(
      id TEXT PRIMARY KEY,delivery TEXT NOT NULL REFERENCES delivery_links(delivery),
      revision INTEGER NOT NULL,kind TEXT NOT NULL,receipt TEXT,UNIQUE(delivery,revision),
      CHECK((revision=1 AND kind='published') OR (revision=2 AND kind='withdrawn'))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS unsent ON delivery_outbox(receipt) WHERE receipt IS NULL;`)
    // 升级前已有的交付保持原可见状态，不对历史交付补发新通知。
    if(migrating) db.exec(`INSERT INTO delivery_links SELECT id,1 FROM deliveries`)
  })
}

export function registerLink(db:DatabaseSync,id:string) {
  if(!db.isTransaction) throw Error('发布必须在原业务事务内')
  db.prepare('INSERT INTO delivery_links VALUES(?,1)').run(id)
  db.prepare("INSERT INTO delivery_outbox VALUES(?,?,1,'published',NULL)").run(randomUUID(),id)
}

export function withdrawLink(db:DatabaseSync,token:string,id:string) {
  return transaction(db,()=>{
    const {user}=member(db,token,'PAY')
    const owner=db.prepare(`SELECT t.user FROM deliveries d JOIN tasks_weekly t ON d.task=t.id
      WHERE d.id=? AND t.project='PAY'`).get(id)
    if(!owner) throw new MissingTask()
    if(owner.user!==user) throw new ReportDenied()
    const changed=db.prepare('UPDATE delivery_links SET revision=2 WHERE delivery=? AND revision=1').run(id)
    if(changed.changes) db.prepare("INSERT INTO delivery_outbox VALUES(?,?,2,'withdrawn',NULL)").run(randomUUID(),id)
    const event=db.prepare('SELECT id FROM delivery_outbox WHERE delivery=? AND revision=2').get(id)
    if(!event) throw Error('撤回缺少事件')
    return String(event.id)
  })
}

export function pending(db:DatabaseSync) {
  return db.prepare(`SELECT id,delivery,revision,kind FROM delivery_outbox
    WHERE receipt IS NULL ORDER BY rowid LIMIT 1`).get() as Notice|undefined
}

export function acknowledge(db:DatabaseSync,notice:Notice,receipt:string) {
  if(!receipt) throw Error('缺少消费凭据')
  const row=db.prepare(`UPDATE delivery_outbox SET receipt=? WHERE id=? AND delivery=?
    AND revision=? AND kind=? AND (receipt IS NULL OR receipt=?)`)
    .run(receipt,notice.id,notice.delivery,notice.revision,notice.kind,receipt)
  if(!row.changes) throw new KeyConflict()
}

export function initReceiver(db:DatabaseSync) {
  db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS seen(
      id TEXT PRIMARY KEY,delivery TEXT NOT NULL,revision INTEGER NOT NULL,kind TEXT NOT NULL,
      receipt TEXT NOT NULL UNIQUE,applied INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS notifications(
      delivery TEXT PRIMARY KEY,revision INTEGER NOT NULL,active INTEGER NOT NULL,writes INTEGER NOT NULL
    ) STRICT;`)
}

export function consume(db:DatabaseSync,event:Notice) {
  return transaction(db,()=>{
    const {id,delivery,revision,kind}=event
    if(!id||!delivery||!(revision===1&&kind==='published'||revision===2&&kind==='withdrawn'))
      throw Error('未知通知')
    const old=db.prepare('SELECT * FROM seen WHERE id=?').get(id)
    if(old) {
      if(old.delivery!==delivery||old.kind!==kind||old.revision!==revision) throw new KeyConflict()
      return {receipt:String(old.receipt),state:'duplicate'}
    }
    const result=db.prepare(`INSERT INTO notifications VALUES(?,?,?,1)
      ON CONFLICT(delivery) DO UPDATE SET revision=excluded.revision,active=excluded.active,writes=writes+1
      WHERE excluded.revision>notifications.revision`).run(delivery,revision,Number(kind==='published'))
    const receipt=randomUUID()
    db.prepare('INSERT INTO seen VALUES(?,?,?,?,?,?)').run(id,delivery,revision,kind,receipt,result.changes)
    return {receipt,state:result.changes?'applied':'stale'}
  })
}
