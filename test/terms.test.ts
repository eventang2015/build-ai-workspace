import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'
import test from 'node:test'
import { delay, instant, loadDictionary, lookup, ruleAt } from '../src/terms.ts'
import dictionary from '../lessons/042/dictionary.json' with {type:'json'}

test('042 生效时点和系统已知时点分别卡一毫秒边界',()=>{
  const db=new DatabaseSync(':memory:')
  try {
    loadDictionary(db)
    const v2=dictionary.rules[1]
    const valid=instant(v2.effective)
    const known=instant(v2.known)
    const query=(at:number,asOf:number)=>ruleAt(db,'PAY','T17',at,asOf)?.version
    assert.equal(query(valid-1,known),1)
    assert.equal(query(valid,known-1),1)
    assert.equal(query(valid,known),2)
    assert.equal(query(valid,instant(dictionary.rules[0].known)-1),undefined)
    assert.equal(ruleAt(db,'OPS','T17',valid,known),undefined)
    assert.equal(lookup(db,'PAY','首次完成')?.authority,'工单状态事件')
    assert.equal(lookup(db,'PAY','不认识'),undefined)
    assert.equal(lookup(db,'OPS','延期'),undefined)
  } finally {db.close()}
})

test('042 未录入不等于没延期，补录猜测不能成为结论',()=>{
  const db=new DatabaseSync(':memory:')
  try {
    loadDictionary(db)
    const at=instant(dictionary.evidence[0].known)
    const q=(t:number)=>delay(db,'PAY','T17',t)
    assert.equal(q(at-1).status,'未核实')
    assert.equal(q(at).status,'延期')
    assert.equal(q(at).rule?.version,1)
    assert.equal(q(at).discussion?.length,0)
    const later=instant(dictionary.evidence[2].known)
    assert.equal(q(later-1).discussion?.length,1)
    assert.equal(q(later).discussion?.length,2)
    assert.equal(q(later).rule?.version,2)
    assert.doesNotMatch(q(later).report,/导致|样本不足/)
    assert.match(q(later).report,/原因未核实/)
    assert.deepEqual(q(later),q(later))
  } finally {db.close()}
})

test('042 重复生效时点与无效时间拒绝，批次整体回滚',()=>{
  assert.equal(instant('2026-12-16T01:00:00Z'),instant('2026-12-16T09:00:00+08:00'))
  for(const bad of ['2026-02-29T09:00:00+08:00','2026-12-16','2026-12-16T09:00:00','2026-12-16T24:00:00Z']) {
    assert.throws(()=>instant(bad))
  }
  const db=new DatabaseSync(':memory:')
  try {
    const bad=structuredClone(dictionary)
    bad.rules[1].effective=bad.rules[0].effective
    assert.throws(()=>loadDictionary(db,bad),/UNIQUE/)
    assert.equal(lookup(db,'PAY','延期'),undefined)
  } finally {db.close()}
})

test('042 客服门店同号工单，不能把事后才知的政策带进当日答复',()=>{
  const db=new DatabaseSync(':memory:')
  try {
    const shop=structuredClone(dictionary)
    shop.project='SHOP'
    shop.rule='退款'
    shop.rules[0].text='到店出示凭证'
    shop.rules[1].text='线上提交凭证'
    loadDictionary(db,shop)
    loadDictionary(db)
    const t=instant(shop.rules[1].known)
    assert.equal(ruleAt(db,'SHOP','T17',t-1,t-1)?.body,'到店出示凭证')
    assert.equal(ruleAt(db,'SHOP','T17',t-1,t)?.body,'线上提交凭证')
    assert.equal(ruleAt(db,'PAY','T17',t-1,t)?.rule,'INT')
  } finally {db.close()}
})
