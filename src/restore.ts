import type { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { transaction } from './snapshot.ts'

export function digest(bytes:string|Uint8Array) {
  return createHash('sha256').update(bytes).digest('hex')
}
export function version(db:DatabaseSync) {
  return Number(db.prepare('PRAGMA user_version').get()!.user_version)
}

// 把恢复当时的转交与交付关系做成核对表。以后查看实时权限仍走原业务接口。
export function migrate(db:DatabaseSync) {
  return transaction(db,()=>{
    const before=version(db)
    if(before===0) {
      db.exec(`CREATE TABLE handover(
        assignment TEXT PRIMARY KEY REFERENCES assignments(id),task TEXT NOT NULL,version INTEGER NOT NULL,
        assignee TEXT NOT NULL,digest TEXT NOT NULL,delivery TEXT REFERENCES deliveries(id),
        FOREIGN KEY(task,version) REFERENCES editions(task,version)
      ) STRICT;
      INSERT INTO handover
        SELECT a.id,c.task,c.version,a.assignee,e.digest,d.id FROM assignments a
        JOIN comments c ON c.id=a.comment
        JOIN editions e ON e.task=c.task AND e.version=c.version
        LEFT JOIN deliveries d ON d.task=c.task AND d.version=c.version;
      PRAGMA user_version=1;`)
    } else if(before!==1) throw Error('不支持的库版本')
    const count=db.prepare('SELECT count(*) n FROM assignments').get()!.n
    const matches=db.prepare(`SELECT count(*) n FROM handover h
      JOIN assignments a ON a.id=h.assignment AND a.assignee=h.assignee
      JOIN comments c ON c.id=a.comment AND c.task=h.task AND c.version=h.version
      JOIN editions e ON e.task=h.task AND e.version=h.version AND e.digest=h.digest
      LEFT JOIN deliveries d ON d.task=h.task AND d.version=h.version
      WHERE h.delivery IS d.id AND (d.id IS NULL OR d.digest=e.digest)`).get()!.n
    if(matches!==count||db.prepare('SELECT count(*) n FROM handover').get()!.n!==count)
      throw Error('移交记录不一致')
    return {before,after:version(db),count:Number(count)}
  })
}

type Grant={project:string,user:string,source:string,version:number,revision:number,allowed:number}
function grants(db:DatabaseSync) {
  return db.prepare(`SELECT project,user,source,version,revision,allowed FROM evidence_access
    ORDER BY project,user,source,version`).all() as Grant[]
}
export function authority(db:DatabaseSync) {
  return transaction(db,()=>{
    const fixed=['tenant_identity','accounts','memberships','export_rights','project_rights',
      'reviewers','document_level','document_rules','delivery_links']
    const boundary=digest(JSON.stringify(fixed.map(table=>db.prepare('SELECT * FROM '+table+' ORDER BY rowid').all())))
    return JSON.stringify({boundary,rows:grants(db)})
  })
}

export function reconcile(db:DatabaseSync,record:string|undefined,head:string|undefined) {
  if(!record||!head||digest(record)!==head) throw Error('无法确认最新授权')
  return transaction(db,()=>{
    const {boundary,rows}=JSON.parse(record)
    const old=JSON.parse(authority(db))
    if(boundary!==old.boundary||!Array.isArray(rows)||rows.length!==old.rows.length)
      throw Error('权限范围发生变化')
    let revoked=0
    for(const [i,row] of (old.rows as Grant[]).entries()) {
      const item=rows[i]
      if(!item||item.project!==row.project||item.user!==row.user||
         item.source!==row.source||item.version!==row.version) throw Error('授权清单不符')
      if(row.revision===item.revision&&row.allowed===item.allowed) continue
      if(!Number.isSafeInteger(item.revision)||item.revision<=row.revision||item.allowed!==0)
        throw Error('只允许补入较新的撤权')
      const update=db.prepare(`UPDATE evidence_access SET allowed=0,revision=?
        WHERE project=? AND user=? AND source=? AND version=? AND revision=?`)
      if(update.run(item.revision,row.project,row.user,row.source,row.version,row.revision).changes!==1)
        throw Error('授权并发变化')
      revoked++
    }
    if(authority(db)!==record) throw Error('授权复查未通过')
    return revoked
  })
}
