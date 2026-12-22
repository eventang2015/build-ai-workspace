import test from 'node:test'
import assert from 'node:assert/strict'
import { seed, confirm, lin, ops, chen, query, day, time } from '../lessons/038/sample.ts'
import { expected } from '../lessons/033/sample.ts'
import { fingerprint, openVectors } from '../src/vector.ts'
import { recall, deliver, remember, reconsider } from '../src/semantic.ts'
import { formatSession } from '../src/format.ts'
import { revoke, stage } from '../src/revisions.ts'
import observed from '../lessons/030/observed.json' with {type:'json'}

const unit=async()=>({model:fingerprint,values:Float32Array.of(1,...Array(511).fill(0))})
const now=()=>time

test('038 同分也先按身份、项目、到期时刻筛选，未授权不调用编码器',async()=>{
  const db=openVectors(':memory:')
  try {
    const ids=await seed(db,unit)
    const hits=await recall(db,lin,query,unit,now)
    assert.deepEqual(hits.ids.sort(),[ids.author,ids.fact].sort())
    assert.deepEqual((await recall(db,lin,query,unit,()=>time+day)).ids,[ids.author])
    assert.equal((await recall(db,lin,query,unit,()=>time+day*7)).rows.length,0)
    assert.deepEqual(reconsider(db,lin,[ids.fact],()=>time+day).reasons,['过期'])
    assert.deepEqual(reconsider(db,chen,hits.ids,now).keys,[])
    assert.deepEqual(reconsider(db,ops,[ids.author],now).reasons,['范围外或已移除'])
    await assert.rejects(recall(db,{...ops,user:'陈'},query,async()=>assert.fail('不应调用')),/访问权/)
    await assert.rejects(remember(db,ops,{kind:'fact',ref:expected},time+1,unit),/来源/)
    const far=async()=>({model:fingerprint,values:Float32Array.of(0,1,...Array(510).fill(0))})
    assert.equal((await recall(db,lin,query,far,now)).ids.length,0)
  } finally {db.close()}
})

test('038 更新与遗忘均移除旧偏好向量，编码期间失效不能写回',async()=>{
  const db=openVectors(':memory:')
  try {
    const ids=await seed(db,unit)
    const current=confirm(db,lin,'明细')
    assert.equal(db.prepare('SELECT 1 FROM memory_vectors WHERE id=?').get(ids.author),undefined)
    await assert.rejects(remember(db,lin,{kind:'format',ref:current},time+1,async()=>{
      const s=formatSession(db,lin)
      s.requestForget()
      s.decide(true)
      return unit()
    }),/编码时来源失效/)
    assert.deepEqual((await recall(db,lin,query,unit,now)).ids,[ids.fact])
    assert.deepEqual((await recall(db,ops,query,unit,now)).ids,[ids.other])
  } finally {db.close()}
})

test('038 撤权或纪要待更正，旧候选不能进入本次调用',async()=>{
  for (const correction of [false,true]) {
    const db=openVectors(':memory:')
    try {
      const {author,fact}=await seed(db,unit)
      if (correction) stage(db,'MIN','correct','new.md',Buffer.from('更正中'))
      else revoke(db,'MIN')
      const report=await deliver(db,lin,observed.markdown,[author,fact],now,async messages=>{
        assert.doesNotMatch(JSON.stringify(messages),/测试组|22日/)
        return observed.results[0].report.raw
      })
      assert.deepEqual(report.selection.reasons,['采用偏好','来源失效'])
      assert.match(report.markdown,/交样责任：未核实/)
      assert.doesNotMatch(report.markdown,/测试组|22日|M1/)
      assert.ok(report.errors.length)
    } finally {db.close()}
  }
})

test('038 生成中到期拒交，模型指纹异常报错，别人的坏行不影响本人的查询',async()=>{
  const db=openVectors(':memory:')
  try {
    const {author,fact,other}=await seed(db,unit)
    let t=time
    await assert.rejects(deliver(db,lin,observed.markdown,[author,fact],()=>t,async()=>{
      t+=day
      return observed.results[0].report.raw
    }),/生成中记忆失效/)
    const change=db.prepare("UPDATE memory_vectors SET model='unknown' WHERE id=?")
    change.run(other)
    assert.equal((await recall(db,lin,query,unit,now)).ids.length,2)
    change.run(fact)
    await assert.rejects(recall(db,lin,query,unit,now),/模型不符/)
  } finally {db.close()}
})

test('038 复算两次真实检索的阈值和消息，失效后无旧正文',async()=>{
  const {readFileSync}=await import('node:fs')
  const {maxDistance}=await import('../src/semantic.ts')
  for (const name of ['plain','observed']) {
    const run=JSON.parse(readFileSync('lessons/038/'+name+'.json','utf8'))
    assert.equal(run.query,query)
    assert.equal(run.fingerprint,fingerprint)
    assert.equal(run.maxDistance,maxDistance)
    for (const group of [run.before,run.after,run.other,run.member,run.tomorrow,run.format,run.unrelated,run.forgotten]) {
      const keys=group.rows.filter((h:{distance:number})=>h.distance<=maxDistance).map((h:{id:string})=>h.id)
      assert.deepEqual(keys,group.ids)
    }
    assert.deepEqual(run.before.ids,[run.ids.fact,run.ids.author])
    assert.deepEqual(run.after.ids,[run.ids.author])
    assert.deepEqual(run.forgotten.ids,[])
    assert.deepEqual(run.first.errors,name==='plain'?['due','source']:[])
    for(const r of [run.stale,run.final]) {
      assert.doesNotMatch(JSON.stringify(r.messages)+r.markdown,/测试组|22日|\[M1\]/)
      assert.match(r.messages.at(-1).content,/原文：无$/)
    }
  }
})
