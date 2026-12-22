import type { DatabaseSync } from 'node:sqlite'
import { ReportDenied } from './errors.ts'
import { transaction } from './snapshot.ts'

export type Action='read'|'review'|'export'
type Role='writer'|'reviewer'|'observer'
const roles:Record<Role,Action[]>={
  writer:['read','export'],reviewer:['read','review'],observer:['read']
}

// 每个企业单独建表。默认许可还要和原有的作者、转交或实际收件关系取交集。
export function initAccess(db:DatabaseSync) {
  transaction(db,()=>{
    if(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='project_rights'").get()) return
    db.exec(`CREATE TABLE project_rights(
      project TEXT,user TEXT,role TEXT NOT NULL CHECK(role IN('writer','reviewer','observer')),
      department TEXT NOT NULL,clearance INTEGER NOT NULL CHECK(clearance BETWEEN 0 AND 3),
      PRIMARY KEY(project,user)
    ) STRICT;
    INSERT INTO project_rights
      SELECT project,user,CASE user WHEN '林' THEN 'writer' WHEN '陈' THEN 'reviewer' ELSE 'observer' END,
      CASE user WHEN '林' THEN '项目' WHEN '陈' THEN '质量' ELSE '运营' END,2
      FROM memberships WHERE project='PAY';
    CREATE TABLE document_level(task TEXT PRIMARY KEY REFERENCES tasks_weekly(id),
      level INTEGER NOT NULL CHECK(level BETWEEN 1 AND 3)) STRICT;
    CREATE TABLE document_rules(task TEXT,version INTEGER,kind TEXT CHECK(kind IN('user','department')),
      subject TEXT,action TEXT CHECK(action IN('read','review','export')),effect TEXT CHECK(effect IN('allow','deny')),
      PRIMARY KEY(task,version,kind,subject,action),FOREIGN KEY(task,version) REFERENCES editions(task,version)
    ) STRICT;
    CREATE TRIGGER label_document AFTER INSERT ON editions BEGIN
      INSERT INTO document_level VALUES(new.task,2) ON CONFLICT DO NOTHING;
    END;
    INSERT INTO document_level SELECT DISTINCT task,2 FROM editions;`)
  })
}

export function evaluateAccess(db:DatabaseSync,user:string,task:string,version:number,action:Action) {
  const info=db.prepare(`SELECT r.role,r.department,r.clearance,l.level
    FROM project_rights r JOIN memberships m USING(project,user)
    JOIN tasks_weekly t ON t.project=r.project JOIN document_level l ON t.id=l.task
    JOIN editions e ON t.id=e.task WHERE r.project='PAY' AND r.user=? AND e.task=? AND e.version=?`)
    .get(user,task,version)
  if(!info) return {allowed:false,reason:'缺少成员或资源登记',listed:false}
  const matches=db.prepare(`SELECT kind,effect,action FROM document_rules
    WHERE task=? AND version=? AND action IN ('read',?)
      AND ((kind='user' AND subject=?) OR (kind='department' AND subject=?))`)
    .all(task,version,action,user,info.department)
  const listed=matches.some(m=>m.action==='read'&&m.effect==='allow')
  const reason=matches.some(m=>m.effect==='deny')?'明确拒绝':
    !roles[info.role as Role].includes(action)?'角色不允许':
    Number(info.clearance)<Number(info.level)?'密级不足':'策略通过'
  return {allowed:reason==='策略通过',reason,listed,info,matches}
}

// 旧教学库继续由原有业务规则管理。已启用企业身份时，缺表或缺项不能放行。
export function permits(db:DatabaseSync,user:string,task:string,version:number,action:Action) {
  if(!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='tenant_identity'").get()) return true
  return evaluateAccess(db,user,task,version,action).allowed
}

export function requireAccess(db:DatabaseSync,user:string,task:string,version:number,action:Action) {
  if(!permits(db,user,task,version,action)) throw new ReportDenied()
}
