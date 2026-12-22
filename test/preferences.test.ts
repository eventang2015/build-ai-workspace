import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { arrange, openPreferences, resolveOrder, saveOrder } from '../src/preferences.ts'
import { personalized } from '../src/personalized.ts'
import { openVectors } from '../src/vector.ts'
import { prepareRankCorpus, expected } from '../lessons/033/sample.ts'
import { revoke } from '../src/revisions.ts'
import { enrich } from '../src/retrieval.ts'
import observed from '../lessons/030/observed.json' with {type:'json'}

const lin={user:'林',project:'PAY'}
test('036 本次不写表，显式确认后关库重读，用户和项目共同隔离',t=>{
  mkdirSync('.local',{recursive:true})
  const dir=mkdtempSync('.local/order-')
  const path=dir+'/order.sqlite'
  let db=openPreferences(path)
  t.after(()=>{if(db.isOpen)db.close();rmSync(dir,{recursive:true})})
  assert.deepEqual(resolveOrder(db,lin,'risk'),{from:'本次',first:'risk'})
  assert.deepEqual(resolveOrder(db,lin),{from:'默认',first:'total'})
  assert.throws(()=>saveOrder(db,lin,'risk','取消'),/未保存/)
  assert.throws(()=>saveOrder(db,lin,'负责人是测试组','确认'),/顺序/)
  assert.equal(db.prepare('SELECT 1 FROM report_order').get(),undefined)
  saveOrder(db,lin,'risk','确认')
  db.close()
  db=openPreferences(path)
  assert.deepEqual(resolveOrder(db,lin,'total'),{from:'本次',first:'total'})
  assert.deepEqual(resolveOrder(db,lin),{from:'已保存',first:'risk'})
  for (const other of [{...lin,user:'陈'},{...lin,project:'OPS'}]) {
    assert.deepEqual(resolveOrder(db,other),{from:'默认',first:'total'})
  }
  saveOrder(db,lin,'total','确认')
  assert.equal(resolveOrder(db,lin).first,'total')
  assert.equal(db.prepare('SELECT count(*) AS n FROM report_order').get()?.n,1)
})

test('036 只调整顺序，旧材料失效后不能借偏好复活引文',async()=>{
  const prefs=openPreferences(':memory:')
  const db=openVectors(':memory:')
  try {
    await prepareRankCorpus(db)
    saveOrder(prefs,lin,'risk','确认')
    const run=async()=>({markdown:(await enrich(db,observed.markdown,[expected],
      async()=>observed.results[0].report.raw)).markdown})
    const initial=await run()
    const first=await personalized(prefs,lin,run)
    assert.match(first.markdown,/私稿）\n阻塞编号：PAY-103/)
    assert.ok(first.markdown.endsWith('完成数：2'))
    assert.deepEqual(first.markdown.split('\n').sort(),initial.markdown.split('\n').sort())
    revoke(db,'MIN')
    const second=await personalized(prefs,lin,run)
    assert.equal(second.first,'risk')
    assert.match(second.markdown,/责任：未核实/)
    assert.doesNotMatch(second.markdown,/22日|M1|测试组/)
  } finally {db.close();prefs.close()}
})

test('036 OPS 对照与非法身份都不查询 PAY，客服来源不能与正文拆开',async()=>{
  const db=openPreferences(':memory:')
  try {
    const forbidden=async()=>{assert.fail('不应读取 PAY')}
    const ops=await personalized(db,{...lin,project:'OPS'},forbidden)
    assert.match(ops.markdown,/OPS-8/)
    assert.doesNotMatch(ops.markdown,/PAY/)
    await assert.rejects(personalized(db,{user:'陈',project:'OPS'},forbidden),/访问权/)
    const draft='# 客服交接\n完成数：1\n阻塞编号：CS-7\n[凭证 A]'
    assert.equal(arrange(draft,'risk'),'# 客服交接\n阻塞编号：CS-7\n[凭证 A]\n完成数：1')
    assert.throws(()=>arrange('# 无统计','total'),/格式/)
  } finally {db.close()}
})
