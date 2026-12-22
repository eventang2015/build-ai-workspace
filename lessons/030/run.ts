import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { build, selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { runTask } from '../../src/workspace.ts'
import { enrich, retrieve, question } from '../../src/retrieval.ts'
import { sample, removeMinutes } from './sample.ts'

mkdirSync('.local',{recursive:true})
const card = selectModel()
const db = await sample()
try {
  await withModel(card,async readyMs => {
    const start = performance.now()
    const {markdown} = await runTask({kind:'draft',sample:'pay'})
    if (!markdown) throw Error('未生成周报')
    const draftMs = Math.round(performance.now()-start)
    const results = []
    for (const removed of [false,true]) {
      if (removed) removeMinutes(db)
      const {docs,exact,top} = retrieve(db)
      const report = await enrich(db,markdown,top.map(hit => hit.chunk.key))
      console.log({removed,count:docs.length})
      console.table(exact.map(({chunk,score}) => ({key:chunk.key,text:chunk.text,score})))
      console.table(top.map(({chunk,score}) => ({key:chunk.key,text:chunk.text,score})))
      console.log('原答',report.raw,'不符字段',report.errors,'交付',report.markdown)
      results.push({removed,count:docs.length,exact,top,report})
      assert.match(report.markdown,/阻塞编号：PAY-103/)
      if (removed) {
        assert.deepEqual(exact,[])
        assert.match(report.markdown,/交样责任：未核实 · 期限：未核实/)
        assert.doesNotMatch(JSON.stringify(report.messages)+report.markdown,/测试组|12月22日|\[M1\]/)
      } else assert.match(report.markdown,/测试组 · 期限：12月22日前 \[M1\]\n\[M1\] MIN:1:2:line:/)
    }
    writeFileSync('.local/bm25.json',JSON.stringify({card,build,readyMs,draftMs,markdown,question,results},null,2))
  })
} finally { db.close() }
