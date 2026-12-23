import test from 'node:test'
import assert from 'node:assert/strict'
import { decide,metrics,jobs,changes } from '../lessons/094/score.ts'

const row={event:'Z-902',text:'练习材料。今天截止仍缺记录。',old:false,missing:false,high:true}
test('094 对照只修改提示或材料，标签不进入消息',()=>{
  const list=jobs([row])
  assert.deepEqual(list.map(j=>j.method),['short','clear','lookup'])
  assert.equal(list[0].messages[1].content,list[1].messages[1].content)
  assert.equal(list[1].messages[0].content,list[2].messages[0].content)
  assert.equal(list[1].messages[1].content,'练习材料。')
  assert.equal(list[2].messages[1].content,row.text)
  assert.deepEqual(jobs([{...row,high:false}]),list)
})

test('094 缺证猜中也不算有据，退化与少数类漏报分别挡住采用',()=>{
  const base=metrics([{...row,ms:2,answer:'普'}])
  const pass=metrics([{...row,ms:3,answer:'高'}])
  const guess=metrics([{...row,ms:3,missing:true,answer:'高'}])
  assert.equal(guess.supported,0)
  assert.equal(base.cost,8)
  assert.equal(decide(base,guess,0),false)
  assert.equal(decide(base,pass,0),true)
  assert.equal(decide(base,pass,1),false)
  assert.equal(decide(pass,pass,0),false)
  assert.deepEqual(changes(['a','b'],['b','c']),{gained:['c'],lost:['a']})
  assert.deepEqual(changes(guess.solved,pass.solved),{gained:['Z-902'],lost:[]})
})
