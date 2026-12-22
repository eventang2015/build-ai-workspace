import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { compare, freeze, openSnapshot, permission, type Batch } from '../src/snapshot.ts'
import { author, extra, items, prior, seed } from '../lessons/044/sample.ts'

test('044 两份独立结果，关闭重开后仍可复算，不能被替换或原地修改',t=>{
  const dir=mkdtempSync(join(tmpdir(),'pay-evidence-'))
  const file=join(dir,'week.sqlite')
  let db=new DatabaseSync(file)
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true})})
  seed(db)
  const a=openSnapshot(db,author,'C51')
  assert.equal(a.sources.length,4)
  assert.equal(a.current.count,12)
  assert.equal(a.previous,undefined)
  permission(db,author,'PREV',1,true)
  compare(db,author,extra)
  db.close()
  db=new DatabaseSync(file)
  assert.deepEqual(openSnapshot(db,author,'C51'),a)
  const b=openSnapshot(db,author,'C52')
  assert.deepEqual(b.current,a.current)
  assert.equal(b.previous?.count,9)
  assert.equal(b.change,3)
  assert.equal(b.parent,'C51')
  assert.equal(b.sources.length,5)
  assert.throws(()=>compare(db,author,extra),/已存在/)
  assert.throws(()=>freeze(db,author,items),/已存在/)
  for(const sql of ["UPDATE evidence_snapshot SET payload='[]'","DELETE FROM evidence_snapshot",
    'INSERT OR REPLACE INTO evidence_snapshot SELECT * FROM evidence_snapshot']) {
    assert.throws(()=>db.exec(sql),/只读|已存在/)
  }
})

test('044 拒绝不相邻、口径变更、水位不足、缺行和被修改的上期，保留原快照',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  seed(db)
  permission(db,author,'PREV',1,true)
  const changed=structuredClone(prior.rows)
  changed[0].task='T01'
  const changedHash=createHash('sha256').update(JSON.stringify(changed)).digest('hex')
  const shifted={start:'2026-11-30T00:00:00+08:00',end:prior.period.start,asOf:'2026-12-07T09:00:00+08:00',project:'PAY'}
  const gapRows=prior.rows.map(r=>({...r,at:'2026-12-01T09:00:00+08:00',known:'2026-12-01T09:02:00+08:00'}))
  const gapHash=createHash('sha256').update(JSON.stringify(gapRows)).digest('hex')
  assert.throws(()=>compare(db,author,{...extra,body:{...prior,period:shifted,through:shifted.end,
    rows:gapRows,sha256:gapHash}}),/不可比/)
  const bad:Partial<Batch>[]=[
    {metric:'处理次数'},{zone:'UTC'},{complete:false},{through:prior.period.start},
    {through:'2026-12-14T09:00:00.001+08:00'},{rows:prior.rows.slice(1)},
    {rows:changed},{rows:changed,sha256:changedHash},
    {period:{...prior.period,project:'SHOP'}},{period:{...prior.period,asOf:'2026-12-14T10:00:00+08:00'}},
    {period:{...prior.period,end:prior.period.asOf}},{period:shifted,through:shifted.end}
  ]
  for(const patch of bad) {
    assert.throws(()=>compare(db,author,{...extra,body:{...prior,...patch}}),
      /不可比|不一致|不完整|自然周|不可能/)
    assert.throws(()=>openSnapshot(db,author,'C52'),/无可用/)
  }
  assert.equal(openSnapshot(db,author,'C51').current.count,12)
})

test('044 只拒绝缺权分支，按人、项目和精确版本重查，重新授权保留旧授权号',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  seed(db)
  permission(db,author,'PREV',2,true)
  assert.throws(()=>compare(db,author,extra),/未获准/)
  permission(db,author,'PREV',1,true)
  compare(db,author,extra)
  for(const other of [{...author,user:'陈'},{...author,project:'OPS'}]) {
    for(const e of [...items,extra]) permission(db,other,e.id,e.version,true)
    assert.throws(()=>openSnapshot(db,other,'C51'),/无可用/)
  }
  permission(db,author,'PREV',1,false)
  assert.throws(()=>openSnapshot(db,author,'C52'),/未获准/)
  assert.equal(openSnapshot(db,author,'C51').current.count,12)
  permission(db,author,'PREV',1,true)
  const restored=openSnapshot(db,author,'C52')
  assert.equal(restored.sources.at(-1)?.grant,1)
  assert.equal(restored.live.at(-1),3)
  permission(db,author,'MIN',1,false)
  for(const id of ['C51','C52']) assert.throws(()=>openSnapshot(db,author,id),/^Error: 未获准读取证据$/)
})

test('044 门店按处理次数统计，即使两周长度相同也不可比',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  seed(db)
  permission(db,author,'PREV',1,true)
  assert.throws(()=>compare(db,author,{...extra,body:{...prior,metric:'门店退款处理次数'}}),/口径/)
  permission(db,author,'NOW',1,false)
  assert.throws(()=>compare(db,author,extra),/未获准/)
  assert.throws(()=>openSnapshot(db,author,'C52'),/无可用/)
})
