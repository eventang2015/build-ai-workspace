import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

function peak(runs, show=false) {
  const events = []
  for (const {started, ended} of runs) {
    assert.ok(Number.isFinite(started) && Number.isFinite(ended) && started < ended, '只统计已完成的正时长区间')
    events.push([started,1],[ended,-1])
  }
  // 同一毫秒的 -1 先于 +1，先让出槽位。
  events.sort(([t,a],[u,b]) => t-u || a-b)
  let count = 0
  let maximum = 0
  for (const [time, delta] of events) {
    count += delta
    if (show) console.log(time, delta < 0 ? '结束' : '开始', count)
    maximum = Math.max(maximum, count)
  }
  return maximum
}

const paper = [[100,700],[150,600],[600,900]].map(([started,ended])=>({started,ended}))
assert.equal(peak(paper.slice(1)),1)
assert.equal(peak([{started:599,ended:900},...paper.slice(0,2)]),3)
assert.throws(()=>peak([{started:150,ended:null}]), /已完成/)
const file = process.argv[2]
const proof = file ? JSON.parse(readFileSync(file,'utf8')).proof : {runs:paper,maximum:2}
const maximum = peak(proof.runs,true)
assert.equal(maximum, proof.maximum)
assert.equal(maximum, 2, '请核对 PAY 两槽实验')
console.log(file ? 'PAY 实验' : '手算样本', '峰值', maximum)
