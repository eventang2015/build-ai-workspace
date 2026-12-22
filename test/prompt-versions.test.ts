import test from 'node:test'
import assert from 'node:assert/strict'
import { grade,jobs,load } from '../lessons/085/score.ts'
import samples from '../lessons/085/dev.json' with {type:'json'}

test('085 按版本只换一个因素，回退加载原版，当前材料逐字不变',()=>{
  const list=jobs()
  assert.equal(list.length,24)
  for(const row of samples) {
    const work=list.filter(j=>j.id===row.id)
    assert.equal(work.length,4)
    for(const j of work) assert.equal(j.messages.at(-1)?.content,row.material)
    const baseline=work.find(j=>j.version==='original'&&!j.rollback)!
    assert.deepEqual(work.at(-1),{...baseline,rollback:true})
  }
  assert.throws(()=>load('../015' as 'original'),/登记/)
})

test('085 固定污染反例，识别猜测与照抄负责人，重载不会把错误判成正确',()=>{
  const row=samples[0]
  const wrong=JSON.stringify({reason:'规则变化',owner:'未核实'})
  const copy=JSON.stringify({reason:'未核实',owner:load('boundary').example.answer.owner})
  assert.deepEqual(grade(row,wrong),['原因无依据'])
  assert.deepEqual(grade(row,copy),['负责人无依据'])
  assert.deepEqual(grade(row,JSON.stringify({reason:'未核实',owner:'未核实'})),[])
  assert.deepEqual(grade(row,wrong),['原因无依据'])
  assert.deepEqual(grade(row,'{"owner":"未核实"}'),['格式错误'])
})
