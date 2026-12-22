import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { evaluate, judge, metrics, questions, summary, type Trial } from '../lessons/034/score.ts'
import { openVectors } from '../src/vector.ts'
import { prepareRankCorpus } from '../lessons/033/sample.ts'
import { readableChunks } from '../src/chunks.ts'
import { team } from '../src/library.ts'

const load = ():Trial => JSON.parse(readFileSync('lessons/034/observed.json','utf8'))

test('034 两条相关材料只有一条在第二名，空题不混入平均值',()=>{
  assert.deepEqual(metrics(['A','B','C'],['B','D']),{precision:1/3,recall:1/2,rr:1/2})
  assert.deepEqual(metrics([],['D']),{precision:0,recall:0,rr:0})
  assert.deepEqual(metrics(['A'],[]),{precision:null,recall:null,rr:null})
})

test('034 注入同一正确事实，缺依据、漏引、错引和日期格式分别判断',()=>{
  const q = questions[0]
  const source = load().docs.find(d=>d.key===q.relevant[0])!
  const raw = (refs:string[],due='12 月 22 日 前') => JSON.stringify({decision:'回答',facts:[due,'测试组'],refs})
  assert.equal(judge(q,[],raw(['S1']),'stop'),'无据结论')
  assert.equal(judge(q,[source],raw([]),'stop'),'漏引')
  assert.equal(judge(q,[source],raw(['S2']),'stop'),'错引或引文不全')
  assert.equal(judge(q,[source],raw(['S1']),'stop'),'通过')
  assert.equal(judge(q,[source],raw(['S1'],'12/22前'),'stop'),'通过')
  assert.equal(judge(q,[source],raw(['S1'],'12月22日'),'stop'),'事实错误')
  assert.equal(judge(q,[source],raw(['S1']),'length'),'生成未完成')
  assert.equal(judge(questions[3],[],'{"decision":"无依据","facts":["测试组"],"refs":[]}','stop'),'无据结论')
  assert.equal(judge(questions[3],[],'{"decision":"无依据","facts":[],"refs":[]}','stop'),'正确拒答')
})

test('034 按原文件重建可见集合，复算四题四路，错换消息和丢行即失败',async()=>{
  const db=openVectors(':memory:')
  try {
    await prepareRankCorpus(db)
    const t=load()
    assert.deepEqual(t.docs,readableChunks(db,team,'line'))
    const rows=evaluate(t)
    assert.equal(rows.length,16)
    assert.equal(summary(rows).length,4)
    assert.equal(rows.filter(r=>r.precision===null).length,4)
    assert.ok(t.answers.every(r=>!r.messages.some(m=>m.content.includes('产品组须在12月15日前'))))
    t.answers[0].messages[1].content+='泄漏'
    assert.throws(()=>evaluate(t))
    const incomplete=load()
    incomplete.answers.pop()
    assert.throws(()=>evaluate(incomplete))
    const other=load()
    other.lists[0].vectors[0]='OTHER:1:1:line:0:80'
    assert.throws(()=>evaluate(other),/不可见/)
  } finally { db.close() }
})

test('034 客服迁移，两个审批记录要求澄清并引用双方',()=>{
  const docs=['CS-7 由店长周一审批。','CS-8 由主管周二审批。'].map((text,i)=>({
    id:'CS',version:1,page:i+1,start:0,end:text.length,path:'审批',key:'CS-'+(i+7),text
  }))
  const q={id:'CS',question:'哪天批？',decision:'澄清',relevant:docs.map(d=>d.key),facts:[]}
  const answer=(refs:string[])=>JSON.stringify({decision:'澄清',facts:[],refs})
  assert.equal(judge(q,docs,answer(['S1','S2']),'stop'),'通过')
  assert.equal(judge(q,docs,answer(['S1']),'stop'),'错引或引文不全')
})
