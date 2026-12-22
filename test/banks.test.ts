import assert from 'node:assert/strict'
import test from 'node:test'
import { openVectors, fingerprint } from '../src/vector.ts'
import { sample, queryBank, setup, adopt, withdraw, version } from '../lessons/039/banks.ts'
import { matchHits, replay, validate } from '../lessons/039/hindsight.ts'
import { lin, chen, ops } from '../lessons/038/sample.ts'

const encode=async()=>({model:fingerprint,values:Float32Array.of(1,...Array(511).fill(0))})

test('039 拒绝的库零读取，关闭数据库时也先返回权限错误',async()=>{
  const db=openVectors(':memory:')
  db.close()
  for (const person of [chen,ops]) {
    await assert.rejects(queryBank(db,person,sample.queries[0],async()=>assert.fail('不许编码')),/拒绝访问/)
    assert.throws(()=>adopt(db,person,'personal',['P1']),/拒绝访问/)
  }
})

test('039 同分冲突先回查来源，混入异库编号、遗忘和撤权均拦截',async()=>{
  const db=openVectors(':memory:')
  try {
    await setup(db,encode)
    const raw=await queryBank(db,chen,sample.queries[2],encode)
    assert.deepEqual(raw.map(r=>r.id),['D1','D2'])
    const keys=['P1','D1','D2','D2']
    assert.deepEqual(adopt(db,chen,'project',keys).map(r=>r.accepted),[false,false,true])
    assert.ok(adopt(db,lin,'personal',['P1'])[0].accepted)
    withdraw(db)
    assert.ok(adopt(db,lin,'project',keys).every(r=>!r.accepted))
    assert.equal(adopt(db,lin,'personal',['P1'])[0].accepted,false)
    assert.equal((await queryBank(db,lin,sample.queries[0],encode)).length,0)
  } finally {db.close()}
})

test('039 协议单测，客服虚构段、同号换文和跨库来源不匹配，不计作服务结果',()=>{
  const raw={results:[
    {text:'CS-1 客服归纳，并无原文'},
    {text:'错文',chunk_id:'a'},
    {text:'对照',chunk_id:'b'}
  ],chunks:{a:{text:'[D2] 已经改动'},b:{text:'[D2] '+sample.events[2].text}}}
  assert.deepEqual(matchHits('project',raw).map(h=>h.id),[null,null,'D2'])
  assert.deepEqual(matchHits('personal',raw).map(h=>h.id),[null,null,null])
})

test('039 缺失待验，旧问题指纹或残缺记录不能回放',()=>{
  assert.equal(replay('lessons/039/not-supplied.json'),undefined)
  const incomplete={mode:'local-hindsight',version:'旧版'} as Parameters<typeof validate>[0]
  assert.throws(()=>validate(incomplete),/版本/)
  incomplete.version=version
  assert.throws(()=>validate(incomplete))
})

test('039 核对随课本地记录的版本、查询与撤权决定，不给缺失的服务打分',async()=>{
  const {default:r}=await import('../lessons/039/local.json',{with:{type:'json'}})
  const db=openVectors(':memory:')
  try {
    await setup(db,encode)
    assert.equal(r.fingerprint,fingerprint)
    assert.equal(r.version,version)
    assert.equal(r.reads,0)
    assert.deepEqual(r.cases.map(c=>c.id),sample.queries.map(q=>q.id))
    for(const c of r.cases) {
      assert.equal(c.service.mode,'待核对，缺服务记录')
      assert.deepEqual(c.local,adopt(db,lin,c.bank,c.raw.map(h=>h.id)))
      assert.ok(c.raw.every((h,i)=>i===0 || h.distance>=c.raw[i-1].distance))
    }
    withdraw(db)
    for (const [i,c] of r.cases.entries()) {
      assert.equal(r.after[i].id,c.id)
      assert.deepEqual(r.after[i].old,adopt(db,lin,c.bank,c.raw.map(h=>h.id)))
      assert.equal(r.after[i].replayed,null)
    }
  } finally {db.close()}
})
