import assert from 'node:assert/strict'
import { createReports } from '../../src/application.ts'
import { permission } from '../../src/snapshot.ts'
import { cli } from '../../workbench/main.mjs'
import { serve } from '../../workbench/api.mjs'
import { setup, fixed } from './sample.mjs'
import { author } from '../044/sample.ts'
import rows from '../043/events.json' with {type:'json'}

// 只为已人工复核的这份导出准备，更新导出时要重新核对时间和重复行。
const picked = rows.filter(r=>r.kind==='正式' && r.state==='完成')
const tasks = [...new Set(picked.map(r=>r.task))].sort()
assert.deepEqual(tasks,Array.from({length:12},(_,i)=>'T'+String(i+1).padStart(2,'0')))
console.log('独立明细',tasks)
const db = setup()
let calls = 0
const generate = createReports(db,{mode:'fixed',invoke:async (...args)=>{
  calls++
  return fixed.invoke(...args)
}}).bind(null,author)
const api = await serve(generate)
const post = () => fetch(api.origin+'/api/reports',{method:'POST',
  headers:{Origin:api.origin,'Content-Type':'application/json'},body:JSON.stringify({project:'PAY'})})
const run = () => cli(generate,['--project','PAY'])
try {
  const a = await run()
  const ok = await post()
  assert.equal(ok.status,201)
  for (const report of [a,await ok.json()]) {
    assert.equal(report.count,tasks.length)
    assert.ok(report.sources.includes('NOW@1'))
  }
  assert.equal(calls,6)
  permission(db,author,'NOW',1,false)
  permission(db,author,'NOW',2,true)
  const before = calls
  await assert.rejects(run(),/未获准读取证据/)
  const denied = await post()
  assert.equal(denied.status,503)
  assert.doesNotMatch(await denied.text(),/12项|NOW@1/)
  assert.equal(calls,before)
  console.log('CLI 拒绝，HTTP',denied.status,'新增调用',calls-before)
} finally { await api.close(); db.close() }
