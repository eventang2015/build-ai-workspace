import test from 'node:test'
import assert from 'node:assert/strict'
import { collect,confusion,dev,keyword,manifest,messages,score } from '../lessons/087/score.ts'
import { build,selectModel } from '../scripts/local.ts'
import { fingerprint } from '../lessons/018/score.ts'

test('087 九成五正确却漏掉全部五条，预测正例为空时精确率未定义',()=>{
  const r=confusion(dev,()=>false)
  assert.deepEqual([r.tn,r.tp,r.fp,r.fn,r.accuracy,r.precision,r.recall,r.f1,r.cost],
    [95,0,0,5,0.95,null,0,0,40])
  const two=confusion([dev[6],dev[16]],keyword)
  assert.deepEqual([two.tp,two.fp,two.precision,two.recall,two.f1],[1,1,0.5,1,2/3])
})

test('087 另册只用于评分，缺证样本保留在整体口径，输入不含编号和答案',()=>{
  assert.equal(dev.filter(d=>d.missing).length,4)
  for(const d of dev) {
    const changed={...d,id:'changed',high:!d.high,missing:!d.missing,audit:'secret'}
    assert.deepEqual(messages(changed),messages(d))
    assert.equal(messages(d)[1].content,d.text)
  }
})

test('087 固定断点只认匹配清单的完整记录，拒绝重复、截断、少跑和消息替换',()=>{
  const call={id:dev[0].id,inputHash:fingerprint(messages(dev[0])),ms:1,
    result:{usage:{prompt_tokens:10,completion_tokens:3,prompt_tokens_details:{cached_tokens:0}},finish:'stop',content:'{"risk":"普"}'}}
  const data={window:2048,manifest,build,weight:selectModel().sha256,templateHash:'4e9918361c284a93880606d182d64da6a9fe97cdc1f5c5a78c1c8840444246fc',calls:[call]}
  assert.equal(collect(data).size,1)
  assert.throws(()=>score(data),/一部分/)
  assert.throws(()=>collect({...data,calls:[call,call]}),/重复/)
  assert.throws(()=>collect({...data,calls:[{...call,inputHash:'x'}]}))
  assert.throws(()=>collect({...data,calls:[{...call,result:{...call.result,finish:'length'}}]}))
  const cached={...call.result.usage,prompt_tokens_details:{cached_tokens:1}}
  assert.throws(()=>collect({...data,calls:[{...call,result:{...call.result,usage:cached}}]}),/缓存/)
  assert.throws(()=>collect({...data,manifest:'x'}),/配置变化/)
})
