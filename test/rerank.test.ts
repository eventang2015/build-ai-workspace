import assert from 'node:assert/strict'
import test from 'node:test'
import { byRule, snapshot } from '../src/rerank.ts'

const item = (key:string,text:string) => ({
  chunk:{key,text,id:'CS',version:1,page:1,start:0,end:text.length,path:''},score:1/61
})
const rows = [item('A','CS-70 已办理'),item('B','CS-7 已签收'),item('C','CS-7 待审批'),item('D','CS-7 已排队')]
const current = (doc:{key:string}) => doc.key!=='B'

test('033 客服审批，先看有效性，再看完整编号，平局沿用原排名',() => {
  const result = byRule('CS-7',rows,current)
  assert.deepEqual(result.map(r=>r.key),['C','D','A','B'])
  assert.deepEqual(result.map(r=>r.priority),[3,3,2,1])
  assert.equal(result[2].exact,false)
  assert.equal(result[3].valid,false)
  assert.deepEqual(byRule('签收',rows,current).map(r=>r.key),['A','C','D','B'])
  assert.deepEqual(byRule('CS-7',[],current),[])
})

test('033 截断后无法补回遗漏，调换顺序不改变候选集合的指纹',() => {
  const lost = byRule('CS-7',rows.slice(0,2),current)
  assert.equal(lost.some(r=>r.valid && r.exact),false)
  assert.equal(snapshot('CS-7',rows,current),snapshot('CS-7',[...rows].reverse(),current))
  assert.notEqual(snapshot('CS-7',rows,current),snapshot('CS-7',rows,()=>true))
  assert.throws(()=>snapshot('CS-7',[rows[0],rows[0]],current),/重复/)
})
