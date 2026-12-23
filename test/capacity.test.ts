import assert from 'node:assert/strict'
import test from 'node:test'
import { distribution,report,type Run } from '../lessons/098/metrics.ts'
const failed:Run={key:'abc',group:'long',queued:10,first:8,complete:12,elapsed:16,
  input:20,output:5,state:'timeout'}
const ok:Run={...failed,state:'sent',queued:0}
test('098 零交付保留实际消耗，单位值留空，重试次数和成本都计入',()=>{
  const zero=report([failed],[],20)
  assert.equal(zero.perDelivery.tokens,null)
  assert.equal(zero.input,20)
  const saved=report([failed,ok],['abc'],45)
  assert.equal(saved.perDelivery.tokens,50)
  assert.equal(saved.perDelivery.workerMs,32)
  assert.equal(saved.perDelivery.currency,null)
  assert.equal(saved.all.endToEnd?.max,26)
  assert.equal(saved.all.afterFirst?.p50,4)
  assert.equal(saved.short.queue,null)
})
test('098 重复回执、已成功再调用、缺失用量或首字晚于结束均拒绝',()=>{
  assert.throws(()=>report([ok],['abc','abc'],20),/重复/)
  assert.throws(()=>report([ok,ok],['abc'],40),/又推理/)
  assert.throws(()=>report([failed],['abc'],20),/不一致/)
  assert.throws(()=>report([ok],[],20),/不一致/)
  for(const patch of [{first:15},{output:0},{complete:Infinity},{input:NaN}])
    assert.throws(()=>report([{...ok,...patch}],['abc'],20),/不完整/)
})
test('098 分位数向上取整，只有四条时尾部就是最大样本',()=>{
  assert.deepEqual(distribution([13,9,0,5]),{n:4,p50:5,p95:13,max:13})
  assert.equal(distribution([]),null)
  assert.throws(()=>distribution([-1]),/不合法/)
})
