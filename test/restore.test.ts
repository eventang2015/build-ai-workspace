import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'
import test,{type TestContext} from 'node:test'
import { openTeam } from '../src/team.ts'
import { initEditions } from '../src/editions.ts'
import { initAccess } from '../src/access.ts'
import { initSharing } from '../src/sharing.ts'
import { permission } from '../src/snapshot.ts'
import { authority,digest,reconcile,migrate,version } from '../src/restore.ts'

function demo(t:TestContext) {
  const db=openTeam(':memory:')
  t.after(()=>db.close())
  initEditions(db)
  initSharing(db)
  initAccess(db)
  db.exec(`CREATE TABLE tenant_identity(id INTEGER,tenant TEXT,epoch TEXT);
    INSERT INTO tenant_identity VALUES(1,'north','test');`)
  return db
}

test('097 缺最新授权或持有旧文件就停止，最新撤权补入一次，不接收恢复后的旧权限',t=>{
  const db=demo(t),source=demo(t)
  const prior=authority(db)
  permission(source,{project:'PAY',user:'周'},'KEEP',1,false)
  const latest=authority(source),head=digest(latest)
  assert.throws(()=>reconcile(db,undefined,head),/无法确认/)
  assert.throws(()=>reconcile(db,prior,head),/无法确认/)
  assert.equal(reconcile(db,latest,head),1)
  assert.equal(reconcile(db,latest,head),0)
  assert.throws(()=>reconcile(db,prior,digest(prior)),/较新的撤权/)
  assert.equal(authority(db),latest)
})

test('097 不能自动扩大授权，后行异常回滚先前变更，角色范围变化也停止',t=>{
  const db=demo(t),prior=authority(db)
  const record=JSON.parse(prior)
  const first=record.rows[0],last=record.rows.at(-1)
  first.allowed=0;first.revision++
  last.allowed=1;last.revision++
  const wrong=JSON.stringify(record)
  assert.throws(()=>reconcile(db,wrong,digest(wrong)),/较新的撤权/)
  assert.equal(authority(db),prior)
  db.exec("DELETE FROM project_rights WHERE user='周'")
  assert.throws(()=>reconcile(db,prior,digest(prior)),/权限范围/)
})

test('097 升级可重入，未来版本拒绝，半套旧表建索引时失败不留下半成品',t=>{
  const db=demo(t)
  assert.deepEqual(migrate(db),{before:0,after:1,count:0})
  assert.deepEqual(migrate(db),{before:1,after:1,count:0})
  db.exec('PRAGMA user_version=2')
  assert.throws(()=>migrate(db),/不支持/)
  const partial=new DatabaseSync(':memory:')
  t.after(()=>partial.close())
  assert.throws(()=>migrate(partial),/no such table/)
  assert.equal(version(partial),0)
  assert.equal(partial.prepare("SELECT name FROM sqlite_schema WHERE name='handover'").get(),undefined)
})
