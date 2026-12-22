import test from 'node:test'
import assert from 'node:assert/strict'
import { initLineage,registerBatch,resources,readArtifact,type NodeId } from '../src/lineage.ts'
import { withdrawMinute,cleanMinute } from '../src/withdrawal.ts'
import { openTeam,login } from '../src/team.ts'
import { initChunks } from '../src/chunks.ts'
import { initRecall } from '../src/semantic.ts'
import { openVectors } from '../src/vector.ts'
import { ReportDenied } from '../src/errors.ts'

function setup(t:{after:(fn:()=>void)=>void}) {
  const db=openTeam(':memory:',openVectors)
  t.after(()=>db.close())
  initChunks(db)
  initRecall(db)
  initLineage(db)
  db.exec(`INSERT INTO sources(id,project,audience) VALUES ('MIN','PAY','team'),('REQ','PAY','team');
    INSERT INTO versions VALUES ('MIN',1,'minutes.pdf','a'),('REQ',1,'requirements.md','b');`)
  const a=login(db,{handle:'author'}).token
  const b=login(db,{handle:'member'}).token
  registerBatch(db,Object.fromEntries(resources.map(id=>[id,'虚构文本 '+id])) as Record<NodeId,string>)
  return {db,a,b,read:(id:NodeId)=>readArtifact(db,a,id)}
}

test('069 缺一条必需边、版本错位或正文被替换时不能读取，退款链保持可读',t=>{
  const {db,b,read}=setup(t)
  assert.equal(read('joint').body,'虚构文本 joint')
  assert.throws(()=>readArtifact(db,b,'minute-memory'),ReportDenied)
  db.exec("DELETE FROM dependencies WHERE child='minute-history'")
  assert.throws(()=>read('joint'),ReportDenied)
  assert.throws(()=>withdrawMinute(db),ReportDenied)
  assert.equal(read('refund-history').body,'虚构文本 refund-history')
  db.exec("UPDATE dependencies SET version=2 WHERE child='refund-brief'")
  assert.throws(()=>read('refund-brief'),ReportDenied)
  db.exec("UPDATE artifacts SET payload='其他内容' WHERE id='refund-history'")
  assert.throws(()=>read('refund-history'),ReportDenied)
})

test('069 受理即拒绝，清理重复运行不会删掉另一条链',t=>{
  const {db,read}=setup(t)
  assert.throws(()=>cleanMinute(db),/尚未受理/)
  const targets=withdrawMinute(db)
  assert.equal(targets.length,8)
  assert.deepEqual(withdrawMinute(db),targets)
  for(const key of targets) assert.throws(()=>read(key),ReportDenied)
  const receipts=cleanMinute(db)
  assert.deepEqual(receipts.map(r=>r.id),targets)
  assert.deepEqual(cleanMinute(db),receipts)
  assert.equal(read('refund-brief').body,'虚构文本 refund-brief')
  assert.equal(db.prepare('SELECT count(payload) n FROM artifacts').get()?.n,5)
})

test('069 清理中断整批回滚，已提交的禁读状态不回滚',t=>{
  const {db,read}=setup(t)
  withdrawMinute(db)
  db.exec(`CREATE TRIGGER stop_cleanup BEFORE INSERT ON cleanup_receipts WHEN new.id='minute-index'
    BEGIN SELECT RAISE(ABORT,'模拟写入失败'); END;`)
  assert.throws(()=>cleanMinute(db),/模拟写入失败/)
  assert.equal(db.prepare('SELECT count(*) n FROM cleanup_receipts').get()?.n,0)
  assert.equal(db.prepare('SELECT count(payload) n FROM artifacts').get()?.n,13)
  assert.throws(()=>read('minute-context'),ReportDenied)
  db.exec('DROP TRIGGER stop_cleanup')
  assert.equal(cleanMinute(db).length,8)
})
