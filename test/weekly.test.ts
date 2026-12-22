import assert from 'node:assert/strict'
import test from 'node:test'
import rows from '../lessons/043/events.json' with {type:'json'}
import { countWeek, deliverWeek, week, weekMessages } from '../src/weekly.ts'

test('043 十六次投递逐行对账，倒序导入不改变判定',()=>{
  const t=countWeek(rows,week)
  assert.equal(t.count,12)
  assert.deepEqual(t.included.map(r=>r.task),Array.from({length:12},(_,i)=>'T'+String(i+1).padStart(2,'0')))
  assert.deepEqual(t.detail.filter(r=>r.reason!=='计入').map(r=>[r.row,r.reason]),
    [[14,'重复'],[15,'重复'],[13,'测试'],[16,'作废']])
  assert.deepEqual(countWeek(rows.toReversed(),week),t)
})

const one=rows[0]
function entry(row:number,at:string,state='完成',task='T01') {
  return {...one,row,event:'A'+row,task,state,at,known:at}
}

test('043 上海周一零点含左不含右，重开后再次完成也不重算',()=>{
  const events=[
    entry(1,'2026-12-13T15:59:59.999Z'),
    entry(2,week.start,'重开'),
    entry(3,one.at),
    entry(4,'2026-12-13T16:00:00Z','完成','T02'),
    entry(5,'2026-12-20T15:59:59.999Z','完成','T03'),
    entry(6,week.end,'完成','T04')
  ]
  const t=countWeek(events,week)
  assert.deepEqual(t.included.map(r=>r.row),[4,5])
  assert.equal(t.detail.find(r=>r.row===3)?.earlier,'A1')
  assert.equal(t.detail.find(r=>r.row===3)?.reason,'已完成过')
  assert.equal(t.detail.at(-1)?.reason,'窗外')
  assert.equal(countWeek(events.slice(1),week).count,3)
})

test('043 迟到事件与同号冲突按知悉时点判断，坏输入不能报零',()=>{
  const later='2026-12-21T09:00:00.001+08:00'
  const changed={...one,row:2,kind:'作废',known:later}
  assert.equal(countWeek([one,changed],week).count,1)
  assert.throws(()=>countWeek([one,changed],{...week,asOf:later}),/冲突/)
  for(const bad of [{project:'OPS'},{row:0},{kind:'未知'},{task:''},{state:'未知'},{known:week.start}])
    assert.throws(()=>countWeek([{...one,...bad}],week))
  assert.throws(()=>countWeek([one,one],week),/UNIQUE/)
  assert.throws(()=>countWeek([],week),/完整/)
  assert.throws(()=>countWeek([one],{...week,asOf:week.start}),/完整上海/)
  assert.throws(()=>countWeek([one],{...week,end:'2026-12-21T00:00:00Z'}),/完整上海/)
})

test('043 模型只见计入项，错误总数与越界推论均不交付',()=>{
  const t=countWeek(rows,week)
  assert.doesNotMatch(JSON.stringify(weekMessages(t)),/T13|T14|作废|测试/)
  assert.equal(deliverWeek(t,'本周首次完成12项。').accepted,true)
  for(const raw of ['本周首次完成16项。','本周首次完成12项。全部已结束。','']) {
    const result=deliverWeek(t,raw)
    assert.equal(result.accepted,false)
    assert.match(result.report,/首次完成12项。/)
    assert.doesNotMatch(result.report,/16项|全部已结束/)
  }
})

test('043 迁移到门店，作废的首次事件不抢占后来的有效记录',()=>{
  const shop=[{...entry(1,week.start),kind:'作废'},entry(2,one.at),entry(3,one.at)]
    .map(e=>({...e,project:'SHOP'}))
  const t=countWeek(shop,{...week,project:'SHOP'})
  // 同一发生时刻，先按知悉时间再按投递行号排序
  assert.deepEqual(t.included.map(r=>r.event),['A2'])
  assert.equal(t.detail.find(r=>r.row===3)?.earlier,'A2')
  shop[2].event='A2'
  const retry=countWeek(shop,{...week,project:'SHOP'})
  assert.equal(retry.count,1)
  assert.equal(retry.detail.find(r=>r.row===3)?.reason,'重复')
})
