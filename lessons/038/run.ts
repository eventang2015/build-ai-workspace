import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { openEncoder } from '../../encoder/runtime.mjs'
import { runTask } from '../../src/workspace.ts'
import { fingerprint, openVectors } from '../../src/vector.ts'
import { revoke } from '../../src/revisions.ts'
import { formatSession } from '../../src/format.ts'
import { deliver, recall, reconsider, maxDistance } from '../../src/semantic.ts'
import { seed, lin, ops, chen, time, day, query } from './sample.ts'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/mem-')
const path=join(dir,'exercise.sqlite')
let db=openVectors(path)
try {
  const start=performance.now()
  const engine=await openEncoder()
  try {
    const {encode}=engine
    const ids=await seed(db,encode)
    db.close()
    db=openVectors(path)
    const now=()=>time
    const before=await recall(db,lin,query,encode,now)
    const other=await recall(db,ops,query,encode,now)
    const member=await recall(db,chen,query,encode,now)
    const unrelated=await recall(db,lin,'怎样给兰花换盆？',encode,now)
    const format=await recall(db,lin,'本周报告应该怎么写？',encode,now)
    const tomorrow=await recall(db,lin,query,encode,()=>time+day)
    const mixed=reconsider(db,lin,[ids.other,ids.member],now)
    const searchMs=Math.round(performance.now()-start)
    assert.deepEqual(before.ids,[ids.fact,ids.author])
    assert.deepEqual(other.ids,[ids.other])
    assert.deepEqual(member.ids,[ids.member])
    assert.deepEqual(mixed.reasons,['范围外或已移除','范围外或已移除'])
    assert.deepEqual(unrelated.ids,[])
    assert.deepEqual(format.ids,[ids.author])
    assert.deepEqual(tomorrow.ids,[ids.author])
    assert.deepEqual(reconsider(db,lin,[],now).detail,'明细')
    console.table(before.rows)
    console.table(other.rows)
    await withModel(selectModel(),async readyMs=>{
      const {markdown}=await runTask({kind:'draft',sample:'pay'})
      if (!markdown) throw Error('未生成周报')
      const first=await deliver(db,lin,markdown,before.ids,now)
      assert.match(first.markdown,/测试组 · 期限：12月22日前 \[M1\]/)
      assert.match(first.messages.at(-1)!.content,/测试组须在12月22日前/)
      revoke(db,'MIN')
      const after=await recall(db,lin,query,encode,now)
      assert.deepEqual(after.ids,[ids.author])
      assert.equal(after.invalid,1)
      const stale=await deliver(db,lin,markdown,before.ids,now)
      assert.deepEqual(stale.selection.reasons,['来源失效','采用偏好'])
      assert.equal(stale.selection.detail,'摘要')
      const s=formatSession(db,lin)
      s.requestForget()
      s.decide(true)
      const forgotten=await recall(db,lin,query,encode,now)
      assert.deepEqual(forgotten.ids,[])
      const final=await deliver(db,lin,markdown,before.ids,now)
      assert.equal(final.selection.detail,'明细')
      assert.deepEqual(final.selection.reasons,['来源失效','范围外或已移除'])
      assert.match(final.markdown,/- PAY-103 ·/)
      for (const r of [stale,final]) {
        assert.doesNotMatch(JSON.stringify(r.messages)+r.markdown,/测试组|22日|\[M1\]/)
        assert.match(r.markdown,/交样责任：未核实/)
      }
      const record={query,time,fingerprint,maxDistance,ids,before,other,member,mixed,unrelated,format,
        tomorrow,searchMs,readyMs,first,after,stale,forgotten,final}
      writeFileSync('.local/semantic-memory.json',JSON.stringify(record,null,2))
      for (const r of [first,stale,final]) console.log(r.selection,r.raw,r.errors,r.markdown)
      console.log('RECALL PASS',searchMs,readyMs)
    })
  } finally {await engine.close()}
} finally {
  if (db.isOpen) db.close()
  rmSync(dir,{recursive:true})
}
