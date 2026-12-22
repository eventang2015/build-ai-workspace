import test from 'node:test'
import assert from 'node:assert/strict'
import { initLineage,registerBatch,resources,readArtifact,type NodeId } from '../src/lineage.ts'
import { prepareGroup,leaveGroup,removeStale } from '../src/group-access.ts'
import { initSharing } from '../src/sharing.ts'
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
  initSharing(db)
  prepareGroup(db)
  const z=login(db,{handle:'reader1'}).token
  return {db,a,b,read:(id:NodeId)=>readArtifact(db,z,id)}
}

test('070 复用前仍查权限，退组保留其他人的同一内容及本人的退款',t=>{
  const {db,b,read}=setup(t)
  const first=read('joint')
  assert.equal(first.hit,false)
  assert.equal(read('joint').hit,true)
  assert.equal(readArtifact(db,b,'joint').digest,first.digest)
  assert.equal(read('refund-index').hit,false)
  assert.deepEqual(leaveGroup(db,'周'),['joint'])
  assert.throws(()=>read('joint'),ReportDenied)
  assert.throws(()=>read('minute-history'),ReportDenied)
  assert.equal(readArtifact(db,b,'joint').hit,true)
  assert.deepEqual(removeStale(db,'周'),['joint'])
  assert.deepEqual(removeStale(db,'周'),[])
  assert.equal(read('refund-index').hit,true)
  assert.throws(()=>leaveGroup(db,'周'),ReportDenied)
})

test('070 同一版本的摘要已损坏时重新计算，来源禁读时不可经缓存取回',t=>{
  const {db,read}=setup(t)
  const first=read('minute-brief')
  db.exec("UPDATE personal_cache SET digest='错误'")
  assert.deepEqual(read('minute-brief'),first)
  db.exec("UPDATE evidence_access SET allowed=0 WHERE source='MIN' AND user='周'")
  assert.throws(()=>read('minute-brief'),ReportDenied)
  assert.equal(read('refund-history').body,'虚构文本 refund-history')
})

test('070 依赖缺失使退组事务拒绝提交，不能只清掉一部分许可',t=>{
  const {db,read}=setup(t)
  read('MIN')
  db.exec("DELETE FROM dependencies WHERE child='joint'")
  assert.throws(()=>leaveGroup(db,'周'),ReportDenied)
  assert.equal(read('MIN').hit,true)
  assert.deepEqual(removeStale(db,'周'),[])
})
