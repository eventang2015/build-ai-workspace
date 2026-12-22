import { createHash } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { Subject } from './preferences.ts'
import { instant } from './terms.ts'
import { countWeek, definition, range, type EventRow, type Period } from './weekly.ts'

export type Batch={
  period:Period,metric:string,zone:string,through:string,complete:boolean,
  expected:number,sha256:string,rows:EventRow[]
}
export type Evidence={id:string,version:number,body:Batch|string}
type Bound=Evidence & {grant:number}
type Snapshot={now:Batch,prior?:Batch,sources:Bound[]}
const base=['NOW','D','MIN','T17-E1']

function inspect(b:Batch,project:string) {
  const {end,asOf}=range(b.period)
  if(b.period.project!==project || b.metric!==definition || b.zone!=='Asia/Shanghai')
    throw Error('项目、时区或口径不一致')
  const through=instant(b.through)
  if(b.complete!==true || through<end || through>asOf || b.expected!==b.rows.length ||
     createHash('sha256').update(JSON.stringify(b.rows)).digest('hex')!==b.sha256 ||
     b.rows.some(r=>instant(r.known)>asOf)) throw Error('数据不完整或超过知悉时点')
  return countWeek(b.rows,b.period)
}

function verify(snapshot:Snapshot,project:string) {
  const current=inspect(snapshot.now,project)
  if(!snapshot.prior) return {current}
  const previous=inspect(snapshot.prior,project)
  const a=range(current.period),b=range(previous.period)
  if(b.end!==a.start || a.asOf-a.end!==b.asOf-b.end) throw Error('时间窗或观察延迟不可比')
  const past=new Set(previous.included.map(r=>r.task))
  if(current.included.some(r=>past.has(r.task))) throw Error('同一任务不可能两周都首次完成')
  return {current,previous,change:current.count-previous.count}
}

export function initEvidence(db:DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS evidence_access(
    project TEXT,user TEXT,source TEXT,version INTEGER CHECK(version>0),
    allowed INTEGER NOT NULL CHECK(allowed IN (0,1)),revision INTEGER NOT NULL,
    PRIMARY KEY(project,user,source,version)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS evidence_snapshot(
    project TEXT,owner TEXT,id TEXT,parent TEXT,
    bindings TEXT NOT NULL CHECK(json_valid(bindings)),payload TEXT NOT NULL CHECK(json_valid(payload)),
    PRIMARY KEY(project,owner,id)
  ) STRICT;
  CREATE TRIGGER IF NOT EXISTS no_snapshot_update BEFORE UPDATE ON evidence_snapshot
    BEGIN SELECT RAISE(ABORT,'快照只读'); END;
  CREATE TRIGGER IF NOT EXISTS no_snapshot_delete BEFORE DELETE ON evidence_snapshot
    BEGIN SELECT RAISE(ABORT,'快照只读'); END;
  CREATE TRIGGER IF NOT EXISTS no_snapshot_replace BEFORE INSERT ON evidence_snapshot
    WHEN EXISTS(SELECT 1 FROM evidence_snapshot WHERE project=new.project AND owner=new.owner AND id=new.id)
    BEGIN SELECT RAISE(ABORT,'快照已存在'); END;`)
  return db
}

export function permission(db:DatabaseSync,s:Subject,source:string,version:number,allowed:boolean) {
  db.prepare(`INSERT INTO evidence_access VALUES(?,?,?,?,?,1)
    ON CONFLICT(project,user,source,version) DO UPDATE SET
    allowed=excluded.allowed,revision=revision+1`).run(s.project,s.user,source,version,Number(allowed))
}

function authorize(db:DatabaseSync,s:Subject,id:string,version:number) {
  const row=db.prepare(`SELECT revision FROM evidence_access
    WHERE project=? AND user=? AND source=? AND version=? AND allowed=1`)
    .get(s.project,s.user,id,version)
  if(!row) throw Error('未获准读取证据')
  return Number(row.revision)
}

export function transaction<T>(db:DatabaseSync,body:()=>T) {
  if(db.isTransaction) return body()
  db.exec('BEGIN IMMEDIATE')
  try {
    const result=body()
    db.exec('COMMIT')
    return result
  } catch(e) { db.exec('ROLLBACK');throw e }
}

function save(db:DatabaseSync,s:Subject,id:string,parent:string|null,sources:Bound[]) {
  const bindings=sources.map(({id,version,grant})=>({id,version,grant}))
  const snap=unpack(sources)
  verify(snap,s.project)
  db.prepare('INSERT INTO evidence_snapshot(project,owner,id,parent,bindings,payload) VALUES(?,?,?,?,?,?)')
    .run(s.project,s.user,id,parent,JSON.stringify(bindings),JSON.stringify(sources))
}

function unpack(sources:Bound[]):Snapshot {
  const now=sources[0].body, prior=sources[4]?.body
  if(typeof now==='string' || typeof prior==='string' ||
     sources.slice(1,4).some(r=>typeof r.body!=='string'||!r.body.trim())) throw Error('来源内容不符')
  return {now,prior,sources}
}

function read(db:DatabaseSync,s:Subject,id:string) {
  const args=[s.project,s.user,id]
  const where=' FROM evidence_snapshot WHERE project=? AND owner=? AND id=?'
  const head=db.prepare('SELECT parent,bindings'+where).get(...args)
  if(!head) throw Error('无可用快照')
  const bindings=JSON.parse(String(head.bindings)) as Omit<Bound,'body'>[]
  const live=bindings.map(item=>authorize(db,s,item.id,item.version))
  const row=db.prepare('SELECT payload'+where).get(...args)!
  const sources=JSON.parse(String(row.payload)) as Bound[]
  return {id,parent:head.parent,live,sources}
}

export function freeze(db:DatabaseSync,s:Subject,sources:Evidence[]) {
  transaction(db,()=>{
    if(sources.length!==base.length || sources.some((r,i)=>r.id!==base[i])) throw Error('本期来源不齐')
    const items=sources.map(r=>({...r,grant:authorize(db,s,r.id,r.version)}))
    save(db,s,'C51',null,items)
  })
}

export function compare(db:DatabaseSync,s:Subject,extra:Evidence) {
  transaction(db,()=>{
    const baseView=read(db,s,'C51')
    if(extra.id!=='PREV' || typeof extra.body==='string' || !extra.body) throw Error('缺少上期')
    const grant=authorize(db,s,extra.id,extra.version)
    save(db,s,'C52','C51',[...baseView.sources.map((r,i)=>({...r,grant:baseView.live[i]})),{...extra,grant}])
  })
}

export function openSnapshot(db:DatabaseSync,s:Subject,id:string) {
  return transaction(db,()=>{
    const view=read(db,s,id)
    return {...view,...verify(unpack(view.sources),s.project)}
  })
}

// 用户自行选文档时，只取 C51 的三项结构化业务依据，纪要由选择清单决定。
export function businessFacts(db:DatabaseSync,s:Subject) {
  return transaction(db,()=>{
    const row=db.prepare(`SELECT bindings FROM evidence_snapshot
      WHERE project=? AND owner=? AND id='C51'`).get(s.project,s.user)
    if(!row) throw Error('无可用快照')
    const refs=JSON.parse(String(row.bindings)) as Omit<Bound,'body'>[]
    const keep=['NOW','D','T17-E1']
    const live=keep.map(id=>{
      const item=refs.find(r=>r.id===id)
      if(!item) throw Error('缺少业务来源')
      return authorize(db,s,id,item.version)
    })
    const sources=db.prepare(`SELECT j.value FROM evidence_snapshot e,json_each(e.payload) j
      WHERE e.project=? AND e.owner=? AND e.id='C51' AND json_extract(j.value,'$.id') IN ('NOW','D','T17-E1')
      ORDER BY j.key`).all(s.project,s.user).map(r=>JSON.parse(String(r.value)) as Bound)
    const now=sources[0].body
    if(typeof now==='string' || !sources.every((r,i)=>r.id===keep[i]) || sources.length!==3) throw Error('业务来源不符')
    return {id:'C51',sources,live,current:inspect(now,s.project)}
  })
}

// 只处理同一统计周期内补到的事件。凭证单独授权，不覆盖最初的 C51。
export function supplement(db:DatabaseSync,s:Subject,batch:Batch) {
  transaction(db,()=>{
    const original=businessFacts(db,s)
    const now=original.sources[0].body
    if(typeof now==='string' || JSON.stringify(now.period)!==JSON.stringify(batch.period) ||
      batch.rows.length<=now.rows.length ||
      JSON.stringify(batch.rows.slice(0,now.rows.length))!==JSON.stringify(now.rows)) throw Error('只允许同一时点补录')
    const grant=authorize(db,s,'NOW',2)
    save(db,s,'C51-R1',original.id,[{id:'NOW',version:2,body:batch,grant},
      ...original.sources.slice(1).map((r,i)=>({...r,grant:original.live[i+1]}))])
  })
}
