import { initOutbox,registerLink } from './outbox.ts'
import { requireAccess,permits } from './access.ts'
import type { Encode } from './revisions.ts'
import { consistent } from './correction.ts'
import { upload,selected } from './selection.ts'
import type { DatabaseSync } from 'node:sqlite'
import { createHash, randomUUID } from 'node:crypto'
import { transaction, permission } from './snapshot.ts'
import { member, MissingTask } from './team.ts'
import { InvalidRequest, ReportDenied } from './errors.ts'
import { openEdition, freezeReport, preview, type Edition, type Reference } from './editions.ts'
import type { taskService } from './tasks.ts'

import { initReviews } from './review.ts'
import { initApprovals,effective,currentVersion,recipients } from './approval.ts'
export { recipients }
const shared=['NOW','D','T17-E1','KEEP','REQ','MIN']
const business=new Set(['NOW','D','T17-E1'])

export function initSharing(db:DatabaseSync) {
  transaction(db,()=>{
    if(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='deliveries'").get()) return
    db.exec(`CREATE TABLE mandatory_docs(source TEXT,version INTEGER,PRIMARY KEY(source,version)) STRICT;
      CREATE TABLE replacements(original TEXT PRIMARY KEY REFERENCES drafts(task),
        rebuilt TEXT NOT NULL UNIQUE REFERENCES drafts(task)) STRICT;
      CREATE TABLE deliveries(
        id TEXT PRIMARY KEY,task TEXT NOT NULL,version INTEGER NOT NULL,digest TEXT NOT NULL,
        audience TEXT NOT NULL,created INTEGER NOT NULL,
        UNIQUE(task,version,audience),FOREIGN KEY(task,version) REFERENCES editions(task,version)
      ) STRICT;
      CREATE TABLE inbox(
        delivery TEXT REFERENCES deliveries(id),user TEXT REFERENCES accounts(user),
        PRIMARY KEY(delivery,user)
      ) STRICT;`)
    for(const [i,user] of recipients.entries()) {
      if(i===0) continue
      db.prepare('INSERT INTO accounts VALUES(?,?)').run('reader'+i,user)
      db.prepare('INSERT INTO memberships VALUES(?,?)').run(user,'PAY')
      for(const id of shared) permission(db,{user,project:'PAY'},id,1,true)
    }
  })
  initReviews(db)
  initApprovals(db)
  initOutbox(db)
}

function accessible(db:DatabaseSync,user:string,project:string,ref:Reference) {
  return !!db.prepare(`SELECT 1 FROM memberships m JOIN evidence_access a USING(project,user)
    WHERE project=? AND user=? AND source=? AND version=? AND allowed=1`)
    .get(project,user,ref.id,ref.version)
}

function refs(item:Edition) {
  return item.sections.flatMap(section=>section.facts.map(f=>f.ref))
}

function classify(db:DatabaseSync,item:Edition) {
  const usable=new Set<string>(),denied=new Set<string>()
  let required=false
  for(const ref of refs(item)) {
    if(recipients.every(user=>accessible(db,user,item.project,ref))) {
      if(!business.has(ref.id)) usable.add(ref.id)
    } else {
      denied.add(ref.id)
      if(business.has(ref.id) || db.prepare('SELECT 1 FROM mandatory_docs WHERE source=? AND version=?')
        .get(ref.id,ref.version)) required=true
    }
  }
  const action=!denied.size?'confirm':required||!usable.size?'stop':'rebuild'
  return {action,documents:[...usable].sort(),missing:[...denied].sort(),recipients}
}

function plan(db:DatabaseSync,token:string,task:string,version=4) {
  const frozen=openEdition(db,token,task,version)
  if(frozen.item.author!=='林') throw new ReportDenied()
  const replacement=db.prepare("SELECT 1 FROM evidence_snapshot WHERE project=? AND owner=? AND id='C51-R1'")
    .get(frozen.item.project,frozen.item.author)
  const policy=classify(db,frozen.item)
  if(!recipients.every(user=>permits(db,user,task,version,'read'))) policy.action='stop'
  if(!consistent(db,frozen.item) || (replacement && ['C51','C52'].includes(frozen.item.snapshot))) policy.action='stop'
  if(version!==currentVersion(db,task) || (version!==4 && policy.action==='rebuild')) policy.action='stop'
  const approval=policy.action==='confirm'?effective(db,frozen.item,frozen.digest):null
  return {...policy,digest:frozen.digest,approval}
}

export function inspect(db:DatabaseSync,token:string,task:string,version=4) {
  return transaction(db,()=>{
    const decision=plan(db,token,task,version)
    const receipt=db.prepare('SELECT id FROM deliveries WHERE task=? AND version=? AND audience=?')
      .get(task,version,JSON.stringify(recipients))
    const withdrawn=receipt&&db.prepare('SELECT 1 FROM delivery_links WHERE delivery=? AND revision=2').get(receipt.id)
    return {...decision,receipt:receipt?.id??null,...(withdrawn?{withdrawn:true}:{})}
  })
}

export async function rebuild(db:DatabaseSync,token:string,task:string,submit:ReturnType<typeof taskService>) {
  const before=plan(db,token,task)
  if(before.action!=='rebuild') throw new ReportDenied('不能替换必需资料或没有可用来源')
  const {documents}=before
  const check=()=>{
    if(JSON.stringify(plan(db,token,task))!==JSON.stringify(before)) throw new ReportDenied()
  }
  const next=await submit(token,'rebuild-'+task,{project:'PAY',documents},undefined,check)
  if(next.state!=='ready') throw new InvalidRequest('重建尚未成功')
  return transaction(db,()=>{
    check()
    const result=freezeReport(db,token,next.id,{note:'仅使用六位接收人共同可读的资料。'})
    if(classify(db,result.item).action!=='confirm') throw new ReportDenied()
    db.prepare('INSERT INTO replacements VALUES(?,?) ON CONFLICT(original) DO NOTHING').run(task,next.id)
    return result
  })
}

export function deliver(db:DatabaseSync,token:string,task:string,input:unknown,version=4) {
  return transaction(db,()=>{
    const decision=plan(db,token,task,version)
    if(decision.action!=='confirm') throw new ReportDenied('版本已变或缺少共同依据')
    if(!input || typeof input!=='object' || Object.keys(input).sort().join()!=='confirm,digest,recipients' ||
      !('confirm' in input) || input.confirm!==true || !('digest' in input) || input.digest!==decision.digest ||
      !('recipients' in input) || JSON.stringify(input.recipients)!==JSON.stringify(recipients))
      throw new InvalidRequest('请重新核对版本及六位接收人')
    if(!decision.approval) throw new ReportDenied('本版缺少有效复核')
    const audience=JSON.stringify(recipients)
    const id=randomUUID()
    const created=db.prepare(`INSERT INTO deliveries VALUES(?,?,?,?,?,?)
      ON CONFLICT(task,version,audience) DO NOTHING`).run(id,task,version,decision.digest,audience,Date.now())
    if(created.changes) {
      registerLink(db,id)
      db.prepare('INSERT INTO delivery_approval VALUES(?,?)').run(id,decision.approval)
      const add=db.prepare('INSERT INTO inbox VALUES(?,?)')
      for(const user of recipients) add.run(id,user)
    }
    return db.prepare('SELECT id,task,version,digest,created FROM deliveries WHERE task=? AND version=? AND audience=?')
      .get(task,version,audience)!
  })
}

export function receive(db:DatabaseSync,token:string,id:string) {
  return transaction(db,()=>receivedBy(db,member(db,token,'PAY').user,id))
}

// 只供已认证的收件箱和受信执行进程共用。执行进程的 user 必须来自任务所有者。
export function receivedBy(db:DatabaseSync,user:string,id:string) {
  return transaction(db,()=>{
    const project='PAY'
    if(!db.prepare('SELECT 1 FROM memberships WHERE project=? AND user=?').get(project,user))
      throw new ReportDenied()
    const row=db.prepare(`SELECT d.task,d.version,d.digest,e.payload,e.digest AS expected
      FROM inbox i JOIN deliveries d ON i.delivery=d.id
      JOIN editions e ON e.task=d.task AND e.version=d.version
      WHERE i.user=? AND d.id=?`).get(user,id)
    if(!row) throw new MissingTask()
    if(!db.prepare('SELECT 1 FROM delivery_links WHERE delivery=? AND revision=1').get(id)) throw new ReportDenied()
    const payload=String(row.payload)
    const item=JSON.parse(payload) as Edition
    if(item.project!==project || item.task!==row.task || item.version!==row.version || row.digest!==row.expected ||
      createHash('sha256').update(payload).digest('hex')!==row.digest) throw Error('版本校验失败')
    requireAccess(db,user,item.task,item.version,'read')
    if(!refs(item).every(ref=>accessible(db,user,project,ref))) throw new ReportDenied()
    return {id,digest:row.digest,view:preview(item)}
  })
}

// 只授权这一轮新上传的文件。旧私稿及其他附件不随它公开。
export async function teamUpload(db:DatabaseSync,token:string,input:unknown,encode:Encode) {
  const scope=member(db,token,'PAY')
  if(scope.user!=='林') throw new ReportDenied()
  if(!input || typeof input!=='object' || !('recipients' in input) ||
    JSON.stringify(input.recipients)!==JSON.stringify(recipients)) throw new InvalidRequest('请确认六人名单')
  const {recipients:_,...fields}=input
  const file=await upload(db,token,fields,encode)
  if(file.state!=='可用') return file
  transaction(db,()=>{
    member(db,token,'PAY')
    selected(db,scope,[file.id])
    for(const user of recipients) {
      if(!db.prepare("SELECT 1 FROM memberships WHERE project='PAY' AND user=?").get(user))
        throw new ReportDenied('成员有变动，文件仍为私有')
      permission(db,{project:'PAY',user},file.id,file.version,true)
    }
  })
  return file
}
