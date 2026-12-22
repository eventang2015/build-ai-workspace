import test from 'node:test'
import assert from 'node:assert/strict'
import { indexBM25, terms } from '../src/bm25.ts'
import { retrieve, enrich } from '../src/retrieval.ts'
import { removeMinutes, sample } from '../lessons/030/sample.ts'
import observed from '../lessons/030/observed.json' with {type:'json'}

test('030 先筛范围再统计，编号完整，手算名次与删除前后原记录一致',async () => {
  const db = await sample()
  try {
    const {docs,exact,top} = retrieve(db)
    assert.equal(docs.length,30)
    assert.ok(docs.every(d => d.id==='MIN' || d.id==='REQ'))
    assert.equal(docs.reduce((n,d) => n+terms(d.text).length,0),368)
    assert.equal(exact.length,3)
    assert.deepEqual(exact.map(h=>h.score.toFixed(4)),['2.4479','2.1292','1.7340'])
    assert.equal(exact[0].chunk.page,1)
    assert.equal(top[0].chunk.key,'MIN:1:2:line:61:90')
    assert.deepEqual(top,observed.results[0].top)
    const keys = top.map(hit => hit.chunk.key)
    const draft = observed.markdown
    const wrong = async () => '{"owner":"财务组"}'
    const result = await enrich(db,draft,keys,wrong)
    assert.deepEqual(result.errors,['字段错误'])
    assert.match(result.markdown,/测试组 · 期限：12月22日前 \[M1\]/)
    removeMinutes(db)
    const after = retrieve(db)
    assert.deepEqual(after.exact,[])
    assert.deepEqual(after.top,observed.results[1].top)
    const none = await enrich(db,draft,keys,wrong)
    assert.match(none.markdown,/阻塞编号：PAY-103/)
    assert.match(none.markdown,/交样责任：未核实/)
    assert.doesNotMatch(JSON.stringify(none.messages)+none.markdown,/测试组|\[M1\]|财务组/)
  } finally { db.close() }
})

test('030 生成中失权，交付前拒绝原引文',async () => {
  const db = await sample()
  try {
    const {top} = retrieve(db)
    await assert.rejects(enrich(db,observed.markdown,[top[0].chunk.key],async () => {
      db.exec("UPDATE sources SET active=0 WHERE id='MIN'")
      return observed.results[0].report.raw
    }),/引用已失效/)
  } finally { db.close() }
})

test('030 迁移到客服，重复词、空库与相邻工单',() => {
  const doc = (key:string,text:string) => ({key,text,id:'CS',version:1,page:1,start:0,end:text.length,path:''})
  const search = indexBM25([doc('A','CS-70 退款 退款'),doc('B','CS-7 退款 状态')])
  assert.deepEqual(search('cs-7！').map(r=>r.chunk.key),['B'])
  assert.deepEqual(search('退款').map(r=>r.chunk.key),['A','B'])
  assert.deepEqual(search('退款 退款'),search('退款'))
  assert.deepEqual(search('钱退回了吗'),[])
  assert.deepEqual(search('?!'),[])
  assert.deepEqual(indexBM25([])('CS-7'),[])
})
