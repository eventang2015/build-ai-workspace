import test from 'node:test'
import assert from 'node:assert/strict'
import { initAccess,evaluateAccess,permits,requireAccess } from '../src/access.ts'
import { DatabaseSync } from 'node:sqlite'
import { ReportDenied } from '../src/errors.ts'

function setup(t:{after:(fn:()=>void)=>void}) {
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec(`CREATE TABLE tenant_identity(id INTEGER PRIMARY KEY);
    CREATE TABLE memberships(project TEXT,user TEXT);
    INSERT INTO memberships VALUES('PAY','林'),('PAY','陈'),('PAY','周');
    CREATE TABLE tasks_weekly(id TEXT PRIMARY KEY,project TEXT);
    INSERT INTO tasks_weekly VALUES('x','PAY');
    CREATE TABLE editions(task TEXT,version INTEGER,PRIMARY KEY(task,version));
    INSERT INTO editions VALUES('x',4);`)
  initAccess(db)
  db.exec("INSERT INTO editions VALUES('x',5)")
  return db
}

test('066 个人允许不能越过角色、部门拒绝和密级，旧版规则不自动套用新版本',t=>{
  const db=setup(t)
  db.exec(`INSERT INTO document_rules VALUES
    ('x',4,'user','周','read','allow'),('x',4,'user','周','export','allow')`)
  assert.equal(evaluateAccess(db,'周','x',4,'read').listed,true)
  assert.equal(evaluateAccess(db,'周','x',4,'export').reason,'角色不允许')
  assert.equal(evaluateAccess(db,'周','x',5,'read').listed,false)
  db.exec("INSERT INTO document_rules VALUES('x',4,'department','运营','read','deny')")
  assert.equal(evaluateAccess(db,'周','x',4,'read').reason,'明确拒绝')
  assert.throws(()=>requireAccess(db,'周','x',4,'read'),ReportDenied)
  db.exec("UPDATE project_rights SET clearance=1 WHERE user='陈'")
  assert.equal(evaluateAccess(db,'陈','x',4,'review').reason,'密级不足')
  db.exec("UPDATE project_rights SET clearance=2 WHERE user='陈'")
  assert.equal(permits(db,'陈','x',4,'review'),true)
})

test('066 缺少项目、成员登记或文档等级均拒绝，重启初始化不会恢复缺失许可',t=>{
  const db=setup(t)
  assert.equal(permits(db,'林','x',4,'export'),true)
  db.exec("DELETE FROM memberships WHERE user='陈';DELETE FROM project_rights WHERE user='周'")
  initAccess(db)
  assert.equal(permits(db,'陈','x',4,'review'),false)
  assert.equal(permits(db,'周','x',4,'read'),false)
  assert.equal(permits(db,'林','x',6,'read'),false)
  db.exec("DELETE FROM document_level WHERE task='x'")
  assert.equal(permits(db,'林','x',4,'read'),false)
})
