import { strict as assert } from 'node:assert'
import test from 'node:test'
import { fuse, hybrid } from '../src/hybrid.ts'
import { embedScope, fingerprint, openVectors } from '../src/vector.ts'
import { readableChunks } from '../src/chunks.ts'
import { team } from '../src/library.ts'
import { prepareCorpus, audit } from '../lessons/031/corpus.ts'
import observed from '../lessons/032/observed.json' with {type:'json'}

const visible = ['A','B','C'].map(key=>({key,text:key,id:'CS',version:1,page:1,start:0,end:1,path:''}))
test('032 客服手算，同路重复只记一次，未授权不占名次，交换榜单平分仍稳定',() => {
  const a = fuse(visible,['OTHER','A','A','B'],['B','A','C'])
  const b = fuse(visible,['B','A','C'],['A','B'])
  assert.deepEqual(a.map(r=>r.chunk.key),['A','B','C'])
  assert.deepEqual(a.map(r=>r.score),b.map(r=>r.score))
  assert.equal(a[0].score,1/61+1/62)
  assert.equal(a[1].score,a[0].score)
  assert.equal(a[2].score,1/63)
  assert.equal(a[2].lexical,null)
  assert.equal(fuse(visible,[],['A'])[0].score,1/61)
  assert.equal(fuse(visible,['B'],[])[0].score,1/61)
  assert.deepEqual(fuse(visible,[],[]),[])
})

test('032 按真实两路名次独立复算交集、并集和倒数和',async () => {
  const db = openVectors(':memory:')
  try {
    await prepareCorpus(db)
    const docs = readableChunks(db,team,'line')
    assert.equal(observed.fingerprint,fingerprint)
    for (const row of observed.results) {
      const left = row.lexical.map(r=>r.key)
      const right = row.semantic.map(r=>r.key)
      assert.deepEqual([...row.overlap].sort(),left.filter(k=>right.includes(k)).sort())
      const actual = fuse(docs,left,right)
      assert.deepEqual(actual.map(r=>r.chunk.key),row.union.map(r=>r.key))
      assert.equal(actual.length,new Set([...left,...right]).size)
      for (const [i,r] of actual.entries()) {
        const score = [left,right].reduce((s,list) => list.includes(r.chunk.key)?
          s+1/(61+list.indexOf(r.chunk.key)):s,0)
        assert.equal(row.union[i].score,score)
        assert.equal(r.score,score)
      }
    }
    assert.equal(observed.results.find(r=>r.query==='PAY-999')?.lexical.length,0)
  } finally { db.close() }
})

test('032 同一范围查询，两路都不能拿其他组或撤回的内容，编码故障向上报错',async () => {
  const db = openVectors(':memory:')
  const encode = async () => {
    const values = new Float32Array(512)
    values[0] = 1
    return {model:fingerprint,values}
  }
  try {
    await prepareCorpus(db)
    await embedScope(db,team,encode)
    await embedScope(db,audit,encode)
    const before = await hybrid(db,team,'PAY-103',encode,100)
    assert.equal(before.vectors.length,32)
    assert.equal(before.overlap.length,3)
    db.exec("UPDATE sources SET active=0 WHERE id='MIN'")
    const after = await hybrid(db,team,'PAY-103',encode,100)
    assert.equal(after.words.length,0)
    assert.equal(after.ranking.length,7)
    assert.ok(after.ranking.every(r=>['REQ','NEAR'].includes(r.chunk.id)))
    await assert.rejects(hybrid(db,team,'PAY-103',async()=>{throw Error('编码失败')}),/编码失败/)
  } finally { db.close() }
})
