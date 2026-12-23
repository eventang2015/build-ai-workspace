import assert from 'node:assert/strict'
import { train, predict, loss, slope } from './hours.ts'

const w = Number(process.argv[2] ?? 1)
assert.ok(Number.isFinite(w) && w >= 0.01 && w <= 10, '中心权重应在 0.01 至 10 之间')
function misses(weight:number) {
  return train.filter(([x,y]) => Math.abs(predict(weight,x)-y) > 0.5).length
}
for(const delta of [0.01,0.001]) {
  const weights = [w-delta,w,w+delta]
  console.table(weights.map(weight=>({weight,errors:misses(weight),loss:loss(weight,train)})))
  const rate = (misses(w+delta)-misses(w-delta))/(2*delta)
  console.log('扰动',delta,'错批数斜率',rate,'平方损失斜率',slope(w,delta))
  assert.ok(Math.abs(slope(w,delta) - 5*(w-2)) < 1e-8)
  if (w===1) assert.deepEqual(weights.map(misses),[2,2,2])
  if (w===1.5) assert.deepEqual(weights.map(misses),[2,1,1])
}
