import assert from 'node:assert/strict'
import { scene } from './sample.ts'
import { author } from '../044/sample.ts'
import { collect, register } from '../../src/coverage.ts'
import { permission } from '../../src/snapshot.ts'
import { indexBM25 } from '../../src/bm25.ts'
import { question } from '../../src/retrieval.ts'

function check(pack,k,ready) {
  const top = indexBM25(pack.ready.flatMap(r=>r.chunks))(question).slice(0,k)
  console.log('候选段',top.map(h=>h.chunk.key),'成功档案',pack.ready.map(r=>r.id+'@'+r.version),
    '可见',pack.total,'覆盖率',pack.ratio)
  assert.equal(top.length,k)
  assert.equal(pack.total,5)
  assert.equal(pack.ready.length,ready)
  assert.equal(pack.ratio,ready/5)
  assert.ok(pack.missing.some(r=>r.id==='BAD' && r.status==='失败'))
}

const db = scene()
try {
  const original = await collect(db,author)
  check(original,3,3)
  check(original,1,3)
  assert.ok(original.missing.some(r=>r.id==='IMG' && r.status==='待处理'))
  // 本课收件箱只保留一版。仅在这次的内存副本中切换输入。
  permission(db,author,'IMG',1,false)
  db.prepare('DELETE FROM document_inbox WHERE project=? AND id=? AND version=1').run('PAY','IMG')
  register(db,{project:'PAY',id:'IMG',version:2,file:'scan-text.md'},Buffer.from('库房清单已复核。'))
  permission(db,author,'IMG',2,true)
  const after = await collect(db,author)
  check(after,1,4)
  assert.ok(after.ready.some(r=>r.id==='IMG' && r.version===2))
} finally {db.close()}
