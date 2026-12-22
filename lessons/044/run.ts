import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { compare, openSnapshot, permission } from '../../src/snapshot.ts'
import { author, extra, prior, seed } from './sample.ts'

const db=new DatabaseSync(':memory:')
try {
  seed(db)
  const show=(id:string)=>{
    const view=openSnapshot(db,author,id)
    console.log(id,'本期',view.current.count,'上期',view.previous?.count??'无可比依据','差值',view.change??'未计算')
    console.table(view.sources.map(({id,version,grant,body},i)=>({
      id,version,grant,live:view.live[i],evidence:typeof body==='string'?body:body.through
    })))
    return view
  }
  const first=show('C51')
  assert.equal(first.current.count,12)
  assert.equal(first.previous,undefined)
  assert.throws(()=>compare(db,author,extra),/未获准/)
  permission(db,author,'PREV',1,true)
  for(const bad of [{metric:'处理次数'},{through:prior.period.start},{complete:false}]) {
    assert.throws(()=>compare(db,author,{...extra,body:{...prior,...bad}}),/不一致|不完整/)
    assert.throws(()=>openSnapshot(db,author,'C52'),/无可用/)
  }
  compare(db,author,extra)
  const next=show('C52')
  assert.deepEqual(next.current,first.current)
  assert.equal(next.previous?.count,9)
  assert.equal(next.change,3)
  assert.deepEqual(first,openSnapshot(db,author,'C51'))
  permission(db,author,'PREV',1,false)
  assert.throws(()=>show('C52'),/未获准/)
  console.log('撤销上期，C52 拒绝，C51 本期',openSnapshot(db,author,'C51').current.count)
  permission(db,author,'MIN',1,false)
  for(const id of ['C51','C52']) assert.throws(()=>show(id),/未获准/)
  console.log('撤销共同依据，两个快照均拒绝')
  console.log('SNAPSHOT PASS 12 9 3')
} finally { db.close() }
