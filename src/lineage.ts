import { reconsider } from './semantic.ts'
import type { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { transaction } from './snapshot.ts'
import { member } from './team.ts'
import { openEdition } from './editions.ts'
import { receive } from './sharing.ts'
import { ReportDenied } from './errors.ts'

// 一个演练库只接收这一批 v1 来源和一份获批 v4。清单与实际依赖边分开核对。
export const parents={
  MIN:[], 'minute-index':['MIN'],'minute-memory':['minute-index'],
  'minute-history':['minute-index'],'minute-context':['minute-history','minute-memory'],
  'minute-brief':['minute-history'],weekly:['minute-index'],
  REQ:[], 'refund-index':['REQ'],'refund-history':['refund-index'],
  'refund-context':['refund-history'],'refund-brief':['refund-context'],
  joint:['minute-brief','refund-brief']
} as const
export type NodeId=keyof typeof parents
export const resources=Object.keys(parents) as NodeId[]
export const hash=(body:string)=>createHash('sha256').update(body).digest('hex')

export function initLineage(db:DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS artifacts(
    id TEXT PRIMARY KEY,version INTEGER NOT NULL,digest TEXT NOT NULL,payload TEXT
  ) STRICT;
  CREATE TABLE IF NOT EXISTS dependencies(
    child TEXT REFERENCES artifacts(id),parent TEXT REFERENCES artifacts(id),
    version INTEGER NOT NULL,PRIMARY KEY(child,parent)
  ) STRICT;
  CREATE INDEX IF NOT EXISTS by_parent ON dependencies(parent,child);
  CREATE TABLE IF NOT EXISTS withdrawals(
    source TEXT PRIMARY KEY,version INTEGER NOT NULL,targets TEXT NOT NULL,state TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS cleanup_receipts(
    source TEXT,id TEXT,rows_removed INTEGER NOT NULL,PRIMARY KEY(source,id)
  ) STRICT;`)
}

export function registerBatch(db:DatabaseSync,contents:Record<NodeId,string>) {
  transaction(db,()=>{
    const save=db.prepare('INSERT INTO artifacts VALUES(?,?,?,?)')
    const link=db.prepare('INSERT INTO dependencies VALUES(?,?,?)')
    for(const key of resources) {
      const body=contents[key]
      if(!body?.trim()) throw Error('缺少成果')
      save.run(key,key==='weekly'?4:1,hash(body),body)
    }
    for(const key of resources) for(const ref of parents[key]) link.run(key,ref,1)
  })
}

function inputs(db:DatabaseSync,id:NodeId) {
  const deps=db.prepare(`SELECT d.parent,d.version,a.version AS current FROM dependencies d
    LEFT JOIN artifacts a ON d.parent=a.id WHERE d.child=? ORDER BY d.parent`).all(id)
  if(deps.some(d=>d.version!==d.current||d.version!==1)||
    JSON.stringify(deps.map(d=>d.parent))!==JSON.stringify([...parents[id]].sort()))
    throw new ReportDenied()
  return parents[id]
}

export function affected(db:DatabaseSync,source:'MIN'|'REQ') {
  for(const id of resources) inputs(db,id)
  const result=db.prepare(`WITH RECURSIVE branch(id) AS (
    SELECT ? UNION SELECT d.child FROM dependencies d JOIN branch b ON d.parent=b.id
  ) SELECT id FROM branch ORDER BY id`).all(source)
  return result.map(r=>r.id as NodeId)
}

export function readArtifact(db:DatabaseSync,token:string,id:NodeId) {
  return transaction(db,()=>{
    const {user}=member(db,token,'PAY')
    if(!Object.hasOwn(parents,id)) throw new ReportDenied()
    const grouped=!!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='coordination'").get()
    if(grouped) {
      const item=db.prepare('SELECT revision,active FROM personal_versions WHERE user=? AND id=?').get(user,id)
      if(item&&item.active!==1) throw new ReportDenied()
    }
    const seen=new Set<NodeId>()
    function verify(key:NodeId) {
      if(seen.has(key)) return
      if((key==='minute-memory'||key==='minute-context')&&user!=='林') throw new ReportDenied()
      if(key==='MIN'||key==='REQ') {
        if(grouped&&key==='MIN'&&!db.prepare('SELECT 1 FROM coordination WHERE user=?').get(user))
          throw new ReportDenied()
        const grant=db.prepare(`SELECT 1 FROM evidence_access e JOIN sources s
          ON s.id=e.source AND s.project=e.project AND s.active=1
          JOIN versions v ON v.id=e.source AND v.version=e.version
          WHERE e.project='PAY' AND e.user=? AND e.source=? AND e.version=1 AND e.allowed=1
          AND NOT EXISTS(SELECT 1 FROM withdrawals WHERE source=e.source)`).get(user,key)
        if(!grant) throw new ReportDenied()
      }
      for(const ref of inputs(db,key)) verify(ref)
      if(key==='minute-memory') {
        const pointer=db.prepare("SELECT payload,digest FROM artifacts WHERE id='minute-memory'").get()
        if(typeof pointer?.payload!=='string'||hash(pointer.payload)!==pointer.digest) throw new ReportDenied()
        const {memory,ref}=JSON.parse(pointer.payload)
        if(reconsider(db,{project:'PAY',user},[memory]).keys[0]!==ref||typeof ref!=='string') throw new ReportDenied()
      }
      seen.add(key)
    }
    verify(id)
    const row=db.prepare('SELECT version,digest,payload FROM artifacts WHERE id=?').get(id)
    if(!row||typeof row.payload!=='string'||hash(row.payload)!==row.digest||
      row.version!==(id==='weekly'?4:1)) throw new ReportDenied()
    function result(body:string) {
      const digest=hash(body)
      if(grouped) {
        db.prepare('INSERT INTO personal_versions VALUES(?,?,1,1) ON CONFLICT DO NOTHING').run(user,id)
        // 完成现时授权和内容验证后才复用上次的摘要。它不能代替原文校验。
        const cached=db.prepare(`SELECT c.digest FROM personal_versions v JOIN personal_cache c
          USING(user,id,revision) WHERE v.user=? AND v.id=? AND v.active=1`).get(user,id)
        if(cached?.digest===digest) return {body,digest:cached.digest,hit:true}
        db.prepare(`INSERT INTO personal_cache SELECT user,id,revision,? FROM personal_versions
          WHERE user=? AND id=? AND active=1 ON CONFLICT(user,id) DO UPDATE
          SET revision=excluded.revision,digest=excluded.digest`).run(digest,user,id)
      }
      return grouped?{body,digest,hit:false}:{body,digest}
    }
    if(id==='weekly') {
      const {task,delivery,digest}=JSON.parse(row.payload)
      const report=user==='林'?openEdition(db,token,task,4):receive(db,token,delivery)
      if(report.digest!==digest) throw new ReportDenied()
      const body=JSON.stringify(report.view)
      return result(body)
    }
    return result(row.payload)
  })
}
