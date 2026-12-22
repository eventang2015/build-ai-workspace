import { requireAccess,permits } from './access.ts'
import { initWorkflow,flowAllows } from './workflow-state.ts'
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { Edition } from './editions.ts'
import { ReportDenied,InvalidRequest } from './errors.ts'
import { transaction } from './snapshot.ts'
import { member } from './team.ts'
import { reviewer,readForReview } from './review.ts'
import { VersionConflict } from './wording.ts'

export const recipients=Object.freeze(['陈','周','吴','许','何','赵'])

export function initApprovals(db:DatabaseSync) {
  initWorkflow(db)
  db.exec(`CREATE TABLE IF NOT EXISTS approvals(
    id TEXT PRIMARY KEY,assignment TEXT NOT NULL REFERENCES assignments(id),
    task TEXT NOT NULL,version INTEGER NOT NULL,digest TEXT NOT NULL,audience TEXT NOT NULL,
    actor TEXT NOT NULL,revision INTEGER NOT NULL,created INTEGER NOT NULL,
    UNIQUE(assignment,digest,audience),FOREIGN KEY(task,version) REFERENCES editions(task,version)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS delivery_approval(
    delivery TEXT PRIMARY KEY REFERENCES deliveries(id),approval TEXT NOT NULL REFERENCES approvals(id)
  ) STRICT;
  CREATE TRIGGER IF NOT EXISTS reviewer_revision BEFORE UPDATE ON reviewers
    WHEN NEW.revision<=OLD.revision
    BEGIN SELECT RAISE(ABORT,'更新资格必须递增修订号'); END;`)
}

export function currentVersion(db:DatabaseSync,task:string) {
  return Number(db.prepare('SELECT max(version) n FROM editions WHERE task=?').get(task)?.n)
}

// 提交前的身份检查。已登录不能代替这一条评论的当前转交。
function ticket(db:DatabaseSync,user:string,id:string) {
  const revision=reviewer(db,user)
  const row=db.prepare(`SELECT a.id,c.task,c.version FROM assignments a
    JOIN comments c ON a.comment=c.id WHERE c.id=? AND a.assignee=? AND a.revision=?`)
    .get(id,user,revision)
  if(!row) throw new ReportDenied()
  const task=String(row.task),version=Number(row.version)
  if(currentVersion(db,task)!==version) throw new VersionConflict()
  return {task,version,revision,assignment:String(row.id)}
}

function independent(db:DatabaseSync,item:Edition,user:string) {
  return item.author!==user && !db.prepare('SELECT 1 FROM manual_edits WHERE task=? AND version=? AND actor=?')
    .get(item.task,item.version,user)
}

export function approve(db:DatabaseSync,token:string,id:string,input:unknown) {
  return transaction(db,()=>{
    const {user}=member(db,token,'PAY')
    const {task,version,revision,assignment}=ticket(db,user,id)
    requireAccess(db,user,task,version,'review')
    const {item,digest}=readForReview(db,token,task,version)
    if(!independent(db,item,user)) throw new ReportDenied()
    if(!input || typeof input!=='object' || Object.keys(input).sort().join()!=='assignment,confirm,digest,recipients' ||
       !('assignment' in input) || input.assignment!==assignment ||
       !('confirm' in input) || input.confirm!==true || !('digest' in input) || input.digest!==digest ||
       !('recipients' in input) || JSON.stringify(input.recipients)!==JSON.stringify(recipients))
      throw new InvalidRequest('请复核本版内容和接收人')
    const audience=JSON.stringify(recipients)
    db.prepare(`INSERT INTO approvals VALUES(?,?,?,?,?,?,?,?,?)
      ON CONFLICT(assignment,digest,audience) DO NOTHING`)
      .run(randomUUID(),assignment,task,version,digest,audience,user,revision,Date.now())
    return db.prepare('SELECT id,version,actor FROM approvals WHERE assignment=? AND digest=? AND audience=?')
      .get(assignment,digest,audience)!
  })
}

// 交付事务中调用。分享服务还要独立检查作者、六位读者及全部资料权限。
export function effective(db:DatabaseSync,item:Edition,digest:string) {
  if(currentVersion(db,item.task)!==item.version) return null
  const rows=db.prepare(`SELECT p.id,p.actor FROM approvals p
    JOIN assignments a ON a.id=p.assignment AND a.assignee=p.actor AND a.revision=p.revision
    JOIN comments c ON c.id=a.comment AND c.task=p.task AND c.version=p.version
    JOIN reviewers r ON r.project=? AND r.user=p.actor AND r.active=1 AND r.revision=p.revision
    JOIN memberships m ON m.project=r.project AND m.user=r.user
    WHERE p.task=? AND p.version=? AND p.digest=? AND p.audience=? ORDER BY p.rowid DESC`)
    .all(item.project,item.task,item.version,digest,JSON.stringify(recipients))
  const active=rows.find(row=>independent(db,item,String(row.actor)) &&
    permits(db,String(row.actor),item.task,item.version,'review') && flowAllows(db,item.task,item.version,String(row.id)))
  return active?String(active.id):null
}
