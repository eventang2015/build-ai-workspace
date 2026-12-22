import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { evaluate,median } from '../lessons/057/score.ts'

const sample=()=>JSON.parse(readFileSync('lessons/057/pairs.json','utf8'))

test('057 按人分组，先算每对，再算中位数，失败不会被总节时抵消',()=>{
  const r=evaluate(sample())
  assert.equal(r.participants,4)
  assert.equal(r.reused,4)
  assert.deepEqual(r.rows.map(row=>[row.manual.total,row.ai.total,row.reduction]),[
    [1800,900,50],[2000,700,65],[600,540,10],[700,560,20],
    [400,480,-20],[450,720,-60],[400,200,50],[350,385,-10]
  ])
  assert.deepEqual(r.people.map(p=>p.median),[57.5,15,-40,20])
  const s=r.overall
  assert.equal(s.wait,400)
  assert.equal(s.aiRework,1030)
  assert.equal(s.takeover,280)
  assert.equal(s.manual,6700)
  assert.equal(s.ai,4485)
  assert.deepEqual(s.rawFailures,['S06','S07'])
  assert.deepEqual(s.takeovers,['S06'])
  assert.deepEqual(s.aiFailures,['S07'])
  assert.equal(s.quality,'失败')
  assert.equal(s.median,15)
  assert.equal(s.qualifiedMedian,10)
  assert.equal(s.qualifying,7)
  assert.match(r.notice,/不能证明真实节时/)
})

test('057 奇偶中位数、全失败、无交付、人工错误和未复用者都有独立结果',()=>{
  assert.equal(median([]),null)
  assert.equal(median([100,-10,2]),2)
  assert.equal(median([-30,2,1,30]),1.5)
  const data=sample()
  data.pairs=data.pairs.slice(0,1)
  data.pairs[0].manual.delivered=11
  data.pairs[0].ai.delivered=null
  data.pairs[0].ai.raw=null
  const r=evaluate(data)
  assert.equal(r.reused,0)
  assert.deepEqual(r.overall.manualFailures,['S01'])
  assert.deepEqual(r.overall.aiFailures,['S01'])
  assert.equal(r.overall.qualifiedMedian,null)
  assert.equal(r.overall.quality,'失败')
})
test('057 拒绝重号、跨类、漏填、负数和零基线',()=>{
  for(const update of [{id:'S02'},{kind:'通知'},{person:' '},{cycle:0},{first:'both'}]) {
    const data=sample()
    Object.assign(data.pairs[0],update)
    assert.throws(()=>evaluate(data))
  }
  for(const field of [undefined,-1,1.2,'40']) {
    const data=sample()
    data.pairs[0].ai.wait=field
    assert.throws(()=>evaluate(data))
  }
  const data=sample()
  for(const field of ['prepare','draft','check','rework']) data.pairs[0].manual[field]=0
  assert.throws(()=>evaluate(data))
  assert.throws(()=>evaluate({source:'pilot',pairs:[]}))
})
