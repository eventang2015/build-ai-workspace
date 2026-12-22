import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { parseSource, saveSources, team } from '../src/library.ts'
import { buildChunks, readableChunks } from '../src/chunks.ts'
import { fingerprint, embedScope, nearest, openVectors } from '../src/vector.ts'
import { prepareCorpus, audit } from '../lessons/031/corpus.ts'

// 人工单位向量只验证查询、持久化和权限，中文编码另跑真实模型。
function unit(x:number,y:number) {
  const vector = new Float32Array(512)
  vector.set([x,y])
  return {model:fingerprint,values:vector}
}
test('031 sqlite-vec 持久化、余弦复算、同分次序、跨项目与撤回',async () => {
  mkdirSync('.local',{recursive:true})
  const path = mkdtempSync('.local/vector-test-')+'/demo.sqlite'
  const first = openVectors(path)
  try {
    assert.throws(() => first.loadExtension('should-never-load'),/not allowed/)
    await prepareCorpus(first)
    await embedScope(first,team,async text => text.startsWith('PAY-103。测试组')?unit(0.6,0.8):unit(0,1))
    await embedScope(first,audit,async () => unit(1,0))
  } finally { first.close() }
  const db = openVectors(path)
  try {
    const query = unit(1,0)
    const hits = nearest(db,team,query,100)
    assert.equal(hits.length,32)
    assert.equal(hits[0].chunk.key,'MIN:1:2:line:61:90')
    assert.ok(Math.abs(hits[0].distance-0.4)<1e-6)
    assert.equal(hits[1].distance,1)
    const rest = hits.slice(1).map(h=>h.chunk.key)
    assert.deepEqual(rest,[...rest].sort())
    assert.equal(nearest(db,audit,query,1)[0].distance,0)
    assert.deepEqual(nearest(db,{...team,audience:'guest'},query,1),[])
    db.exec("UPDATE sources SET active=0 WHERE id='MIN'")
    assert.equal(nearest(db,team,query,100).length,7)
    assert.equal(nearest(db,audit,query,100).length,6)
    assert.throws(() => nearest(db,team,{...query,model:'other'},5),/模型/)
    assert.throws(() => nearest(db,team,{...query,values:query.values.slice(1)},5),/维度/)
    assert.throws(() => nearest(db,team,unit(0,0),5),/归一化/)
    assert.throws(() => nearest(db,team,unit(NaN,0),5),/归一化/)
    assert.throws(() => nearest(db,team,query,0),/候选/)
    db.exec("UPDATE embeddings SET model='wrong'")
    assert.throws(() => nearest(db,team,query,5),/重建/)
  } finally { db.close() }
})

test('031 客服迁移，建库中失权、换版本与编到一半失败',async () => {
  const db = openVectors(':memory:')
  const scope = {project:'CS',audience:'lead'}
  const src = {...scope,id:'CASE',file:'case.md',version:1}
  try {
    saveSources(db,[await parseSource(src,Buffer.from('CS-7 退回\nCS-8 换货'))])
    buildChunks(db,scope,'line')
    const query = unit(1,0)
    await assert.rejects(embedScope(db,scope,async () => {
      db.exec("UPDATE sources SET active=0 WHERE id='CASE'")
      return query
    }),/建库期间/)
    assert.equal(db.prepare('SELECT count(*) n FROM embeddings').get()?.n,0)
    db.exec("UPDATE sources SET active=1 WHERE id='CASE'")
    await embedScope(db,scope,async () => query)
    await assert.rejects(embedScope(db,scope,async text => {
      if (text.startsWith('CS-8')) throw Error('编码中断')
      return unit(0,1)
    }),/中断/)
    assert.equal(nearest(db,scope,query,1)[0].distance,0)
    saveSources(db,[await parseSource({...src,version:2},Buffer.from('CS-7 已受理'))])
    buildChunks(db,scope,'line')
    assert.equal(readableChunks(db,scope,'line').length,1)
    assert.throws(() => nearest(db,scope,query,1),/重建/)
    await embedScope(db,scope,async () => query)
    assert.equal(nearest(db,scope,query,1)[0].chunk.version,2)
  } finally { db.close() }
})
