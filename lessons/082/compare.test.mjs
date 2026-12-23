import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compare} from './compare.mjs'

const first=[
  {id:'X',sentence:'请测试组交样',quote:'缺期限',score:1,why:'期限不明'},
  {id:'Y',sentence:'请产品组交样',quote:'产品组',score:0,why:'责任方冲突'}
]
const other=[first[1],{...first[0],score:2,why:'只考虑了动作'}]
const decision=first.map(({id,score,why})=>({id,final:score,why}))
test('按题号配对两份不同顺序的评分，裁决保留理由',()=>{
  assert.deepEqual(compare(first,other,decision),['X'])
  assert.deepEqual(compare(first,first,decision),[])
})
test('拒绝异题、缺题、重复题号与改动的题面',()=>{
  for(const change of [{id:'Z'},{id:'Y'},{sentence:'请测试组交表'}]){
    assert.throws(()=>compare(first,[other[0],{...other[1],...change}],decision),/题号|题面/)
  }
  assert.throws(()=>compare(first,other.slice(1),decision),{name:'ZodError'})
})
test('拒绝空白理由、缺字段、多字段和不合法的分值',()=>{
  for(const change of [{why:'  '},{quote:undefined},{extra:1},{score:'2'},{score:1.5},{score:3}]){
    assert.throws(()=>compare([{...first[0],...change},first[1]],other,decision),{name:'ZodError'})
  }
  for(const change of [{why:''},{final:null},{final:-1}]){
    assert.throws(()=>compare(first,other,[{...decision[0],...change},decision[1]]),{name:'ZodError'})
  }
})
