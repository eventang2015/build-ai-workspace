import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { openEncoder } from '../../encoder/runtime.mjs'
import { hybrid } from '../../src/hybrid.ts'
import { fingerprint, openVectors } from '../../src/vector.ts'
import { team } from '../../src/library.ts'

const db = openVectors('.local/semantic.sqlite')
try {
  if (!db.prepare("SELECT name FROM sqlite_schema WHERE name='chunks'").get()) {
    throw Error('请先运行 npm run vector -- build')
  }
  const start = performance.now()
  const engine = await openEncoder()
  try {
    const loadMs = Math.round(performance.now()-start)
    const cases = process.argv.length>2 ? [process.argv.slice(2).join(' ')] :
      ['PAY-103','办理退钱时得记下哪些信息？','PAY-103 的脱敏回调样本最迟哪天由哪个部门提交？','PAY-999']
    const results = []
    for (const query of cases) {
      const t = performance.now()
      const {words,vectors,ranking,overlap} = await hybrid(db,team,query,engine.encode)
      const ms = Math.round((performance.now()-t)*10)/10
      const lexical = words.map(r=>({key:r.chunk.key,score:r.score}))
      const semantic = vectors.map(r=>({key:r.chunk.key,distance:r.distance}))
      const union = ranking.map(({chunk,lexical,semantic,score}) =>
        ({key:chunk.key,lexical,semantic,score,text:chunk.text}))
      assert.equal(new Set(union.map(r=>r.key)).size,words.length+vectors.length-overlap.length)
      assert.ok(ranking.every(r=>!['OTHER','COPY'].includes(r.chunk.id)))
      console.log(query,'交集',overlap,'并集',union.length,'耗时 ms',ms)
      console.table(union)
      results.push({query,lexical,semantic,overlap,union,ms})
    }
    writeFileSync('.local/hybrid.json',JSON.stringify({fingerprint,depth:5,constant:60,
      loadMs,peakKiB:process.resourceUsage().maxRSS,results},null,2))
  } finally { await engine.close() }
} finally { db.close() }
