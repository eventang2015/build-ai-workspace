import test from 'node:test'
import assert from 'node:assert/strict'
import { brief, collect, coverageText, inventory, register } from '../src/coverage.ts'
import { permission } from '../src/snapshot.ts'
import { author } from '../lessons/044/sample.ts'
import { scene } from '../lessons/045/sample.ts'

const wrong=async()=>({content:'已完整汇总，完成16项。',usage:{},finish:'stop'})
const guess=async()=>JSON.stringify({blocked:'PAY-103',owner:'产品组',due:'明天',source:'M2'})

test('045 覆盖按授权文件计，真实解析失败和无文本页分别保留',async t=>{
  const db=scene()
  t.after(()=>db.close())
  const pack=await collect(db,author)
  assert.deepEqual(pack.ready.map(r=>r.id),['KEEP','MIN','REQ'])
  assert.deepEqual(pack.missing.map(r=>[r.id,r.status]),[['BAD','失败'],['IMG','待处理']])
  assert.equal(pack.ratio,0.6)
  assert.ok(pack.ready.flatMap(r=>r.chunks).length>5)
  assert.doesNotMatch(JSON.stringify(pack),/restricted-ledger|QZ491|HIDDEN/)
  assert.equal(inventory(db,{...author,project:'OPS'}).length,0)
  const empty=await collect(db,{...author,user:'陈'})
  assert.equal(empty.ratio,null)
  assert.match(coverageText(empty),/不可计算/)
})

test('045 前三段不替代清单，原答臆测与完整汇总声明被隔离',async t=>{
  const db=scene()
  t.after(()=>db.close())
  const v=await brief(db,author,wrong,guess)
  assert.equal(v.top.length,3)
  assert.ok(v.top.some(k=>k.startsWith('MIN:1:2:')))
  assert.deepEqual(v.answer.errors,['owner','due','source'])
  assert.match(v.answer.markdown,/测试组 · 期限：12月22日前/)
  assert.equal(v.accepted,false)
  for(const fact of ['12项','3/5（60%）','2026-12-14','2026-12-21','失败 checklist.md',
      '待处理 scan.pdf','延期原因未核实','[MIN:1:2:','[REQ:1:','[KEEP:1:']) assert.ok(v.report.includes(fact))
  assert.doesNotMatch(v.report,/完整汇总|16项|产品组/)
  assert.doesNotMatch(JSON.stringify(v),/restricted-ledger|QZ491|HIDDEN/)
})

test('045 清单变化、撤销共享纪要和撤销统计来源都能阻止迟到结果',async t=>{
  const db=scene()
  t.after(()=>db.close())
  const active=collect(db,author)
  permission(db,author,'REQ',1,false)
  await assert.rejects(active,/范围已变/)
  assert.equal((await collect(db,author)).total,4)
  await assert.rejects(brief(db,author,async()=>{
    permission(db,author,'NOW',1,false)
    return wrong()
  },guess),/未获准/)
  permission(db,author,'NOW',1,true)
  let calls=0
  await assert.rejects(brief(db,author,async()=>{calls++;return wrong()},async()=>{
    permission(db,author,'MIN',1,false)
    return guess()
  }),/范围已变/)
  assert.equal(calls,0)
  assert.doesNotMatch(JSON.stringify(await collect(db,author)),/minutes.pdf|测试组/)
})

test('045 门店迁移按文件计数，一页无正文时整份待处理',async t=>{
  const db=scene()
  t.after(()=>db.close())
  const shop={project:'SHOP',user:'林'}
  for(const [id,body] of [['A','申请\n<!-- page -->\n回执'],['B','复核\n<!-- page -->\n ']]) {
    register(db,{id,project:'SHOP',version:1,file:id+'.md'},Buffer.from(body))
    permission(db,shop,id,1,true)
  }
  const p=await collect(db,shop)
  assert.equal(p.ratio,0.5)
  assert.equal(p.ready[0].chunks.length,2)
  assert.equal(p.missing[0].status,'待处理')
  permission(db,shop,'B',1,false)
  const full=await collect(db,shop)
  assert.equal(full.ratio,1)
  assert.doesNotMatch(coverageText(full),/仅汇总|待处理|B.md/)
  db.exec("UPDATE document_inbox SET bytes=x'01' WHERE project='SHOP' AND id='A'")
  await assert.rejects(collect(db,shop),/摘要不一致/)
})
