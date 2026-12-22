import { evaluateAccess,requireAccess } from './access.ts'
import { createHash,randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { transaction } from './snapshot.ts'
import { member,MissingTask } from './team.ts'
import { ReportDenied,InvalidRequest } from './errors.ts'
import { insertEdition,openEdition,preview,type Edition } from './editions.ts'
import { blocks,differences,rewrite } from './wording.ts'
import { consistent } from './correction.ts'

export class EditConflict extends Error {
  version:number
  changed:string[]
  constructor(version:number,changed:string[]) {
    super('基准版本已过期')
    this.version=version
    this.changed=changed
  }
}

export function initReviews(db:DatabaseSync) {
  transaction(db,()=>{
    if(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='reviewers'").get()) return
    db.exec(`CREATE TABLE reviewers(
      project TEXT,user TEXT,active INTEGER NOT NULL CHECK(active IN(0,1)),revision INTEGER NOT NULL,
      PRIMARY KEY(project,user)
    ) STRICT;
    INSERT INTO reviewers VALUES('PAY','陈',1,1);
    CREATE TABLE comments(
      id TEXT PRIMARY KEY,task TEXT NOT NULL,version INTEGER NOT NULL,block TEXT NOT NULL,
      actor TEXT NOT NULL,body TEXT NOT NULL,FOREIGN KEY(task,version) REFERENCES editions(task,version)
    ) STRICT;
    CREATE TABLE assignments(
      id TEXT PRIMARY KEY,comment TEXT NOT NULL REFERENCES comments(id),assignee TEXT NOT NULL,
      revision INTEGER NOT NULL,UNIQUE(comment,assignee,revision)
    ) STRICT;
    CREATE TABLE manual_edits(
      task TEXT,version INTEGER,actor TEXT NOT NULL,PRIMARY KEY(task,version),
      FOREIGN KEY(task,version) REFERENCES editions(task,version)
    ) STRICT;`)
  })
}

export function reviewer(db:DatabaseSync,user:string) {
  const grant=db.prepare(`SELECT r.revision FROM reviewers r JOIN memberships m USING(project,user)
    WHERE r.project='PAY' AND r.user=? AND r.active=1`).get(user)
  if(!grant) throw new ReportDenied()
  return Number(grant.revision)
}

function checkRefs(db:DatabaseSync,user:string,item:Edition) {
  const allowed=db.prepare(`SELECT 1 FROM evidence_access
    WHERE project=? AND user=? AND source=? AND version=? AND allowed=1`)
  for(const s of item.sections) for(const {ref} of s.facts)
    if(!allowed.get(item.project,user,ref.id,ref.version)) throw new ReportDenied()
}

function raw(db:DatabaseSync,task:string,version:number) {
  const row=db.prepare(`SELECT e.payload,e.digest,t.user,t.project,d.id AS draft FROM editions e
    JOIN tasks_weekly t ON e.task=t.id JOIN drafts d ON d.task=e.task WHERE e.task=? AND e.version=?`).get(task,version)
  if(!row) throw new MissingTask()
  const body=String(row.payload)
  const item=JSON.parse(body) as Edition
  const digest=createHash('sha256').update(body).digest('hex')
  if(row.digest!==digest || item.version!==version || item.task!==task ||
    item.project!=='PAY' || item.project!==row.project || item.author!==row.user || item.draft!==row.draft) throw Error('版本绑定错误')
  return {item,digest}
}

export function readForReview(db:DatabaseSync,token:string,task:string,version:number) {
  const {user}=member(db,token,'PAY')
  const meta=db.prepare('SELECT user FROM tasks_weekly WHERE project=? AND id=?').get('PAY',task)
  if(!meta) throw new MissingTask()
  if(meta.user===user) return openEdition(db,token,task,version)
  const revision=reviewer(db,user)
  const assigned=db.prepare(`SELECT 1 FROM assignments a JOIN comments c ON a.comment=c.id
    WHERE c.task=? AND c.version=? AND a.assignee=? AND a.revision=?`).get(task,version,user,revision)
  if(!assigned) throw new ReportDenied()
  requireAccess(db,user,task,version,'read')
  const result=raw(db,task,version)
  checkRefs(db,user,result.item)
  return {...result,view:preview(result.item)}
}

export function thread(db:DatabaseSync,token:string,task:string,version:number) {
  return transaction(db,()=>{
    const {item,view,digest}=readForReview(db,token,task,version)
    const comments=db.prepare(`SELECT id,actor,block,body FROM comments
      WHERE task=? AND version=? ORDER BY rowid`).all(task,version)
    return {task,version,owner:item.author,view,digest,comments,note:item.note}
  })
}

export function anchor(db:DatabaseSync,token:string,id:string) {
  const comment=db.prepare('SELECT task,version FROM comments WHERE id=?').get(id)
  if(!comment) throw new MissingTask()
  return transaction(db,()=>{
    const data=thread(db,token,String(comment.task),Number(comment.version))
    const {user}=member(db,token,'PAY')
    const assignment=user===data.owner?null:db.prepare(
      'SELECT id FROM assignments WHERE comment=? AND assignee=? AND revision=?'
    ).get(id,user,reviewer(db,user))?.id??null
    return {...data,assignment}
  })
}

export function comment(db:DatabaseSync,token:string,task:string,version:number,input:unknown) {
  return transaction(db,()=>{
    const {item}=readForReview(db,token,task,version)
    const {user}=member(db,token,item.project)
    if(!input || typeof input!=='object' || !('block' in input) || typeof input.block!=='string' ||
      !blocks(item).has(input.block) || !('body' in input) || typeof input.body!=='string' ||
      !input.body.trim() || input.body.length>200) throw new InvalidRequest('请填写区块及 200 字以内的评论')
    const id=randomUUID()
    db.prepare('INSERT INTO comments VALUES(?,?,?,?,?,?)')
      .run(id,task,version,input.block,user,input.body.trim())
    return {id}
  })
}

export function assign(db:DatabaseSync,token:string,id:string,user:unknown) {
  return transaction(db,()=>{
    const row=db.prepare('SELECT task,version FROM comments WHERE id=?').get(id)
    if(!row) throw new MissingTask()
    const {item}=openEdition(db,token,String(row.task),Number(row.version))
    if(typeof user!=='string' || user===item.author) throw new ReportDenied()
    const revision=reviewer(db,user)
    checkRefs(db,user,item)
    db.prepare(`INSERT INTO assignments VALUES(?,?,?,?)
      ON CONFLICT(comment,assignee,revision) DO NOTHING`).run(randomUUID(),id,user,revision)
    return db.prepare('SELECT id FROM assignments WHERE comment=? AND assignee=? AND revision=?')
      .get(id,user,revision)!
  })
}

export function todos(db:DatabaseSync,token:string) {
  const {user}=member(db,token,'PAY')
  const revision=reviewer(db,user)
  const list=db.prepare(`SELECT a.id,a.comment,c.task,c.version,c.block FROM assignments a
    JOIN comments c ON a.comment=c.id WHERE a.assignee=? AND a.revision=? ORDER BY a.rowid DESC`)
    .all(user,revision)
  return list.filter(r=>{
    try { readForReview(db,token,String(r.task),Number(r.version));return true }
    catch(error) { if(error instanceof ReportDenied) return false;throw error }
  })
}

export function edit(db:DatabaseSync,token:string,task:string,version:number,input:unknown) {
  return transaction(db,()=>{
    const {item,digest}=readForReview(db,token,task,version)
    if(!input || typeof input!=='object' || !('note' in input) || typeof input.note!=='string' ||
      !('base' in input) || Object.keys(input).sort().join()!=='base,note') throw new InvalidRequest('需要原版摘要与新说明')
    const head=Number(db.prepare('SELECT max(version) n FROM editions WHERE task=?').get(task)?.n)
    if(head!==version || input.base!==digest)
      throw new EditConflict(head,differences(item,raw(db,task,head).item))
    const updated=rewrite(item,input.note)
    if(!consistent(db,updated)) throw new InvalidRequest('数据冲突')
    const {user}=member(db,token,item.project)
    insertEdition(db,updated)
    db.prepare('INSERT INTO manual_edits VALUES(?,?,?)').run(task,updated.version,user)
    return {version:updated.version}
  })
}

// 显式列入阅读名单只开放只读预览，不会产生复核资格。
export function showDocument(db:DatabaseSync,token:string,task:string,version:number) {
  return transaction(db,()=>{
    const {user}=member(db,token,'PAY')
    const decision=evaluateAccess(db,user,task,version,'read')
    if(!decision.allowed) throw new ReportDenied()
    if(!decision.listed) {
      const {view,digest}=readForReview(db,token,task,version)
      return {view,digest}
    }
    const {item,digest}=raw(db,task,version)
    checkRefs(db,user,item)
    return {view:preview(item),digest}
  })
}
