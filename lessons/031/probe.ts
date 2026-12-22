import { writeFileSync } from 'node:fs'
import { openEncoder } from '../../encoder/runtime.mjs'
import { openVectors, nearest, fingerprint } from '../../src/vector.ts'
import { team } from '../../src/library.ts'
import { indexBM25 } from '../../src/bm25.ts'
import { readableChunks } from '../../src/chunks.ts'

const cases = [
  ['回调样本由谁负责，什么时候交？','MIN:1:2:line:61:90'],
  ['PAY-103','MIN:1:2:line:61:90'],
  ['联调用的示例数据该找哪个小组要？','MIN:1:2:line:61:90'],
  ['联调同事在等哪方交例子，最迟几号？','MIN:1:2:line:61:90'],
  ['PAY-103 的脱敏回调样本最迟哪天由哪个部门提交？','MIN:1:2:line:61:90'],
  ['办理退钱时得记下哪些信息？','REQ:1:1:line:59:91'],
  ['怎样去掉个人信息再交测试数据？','REQ:1:1:line:17:50']
]
const db = openVectors('.local/semantic.sqlite')
try {
  const docs = readableChunks(db,team,'line')
  const search = indexBM25(docs)
  const engine = await openEncoder()
  try {
    const rows = []
    for (const [query,key] of cases) {
      if (!docs.some(doc=>doc.key===key)) throw Error('目标资料缺失，检查样本版本')
      const hits = nearest(db,team,await engine.encode(query),docs.length)
      const index = hits.findIndex(h=>h.chunk.key===key)
      if (index<0) throw Error('完整集合缺少目标向量')
      const lexical = search(query).findIndex(h=>h.chunk.key===key)
      rows.push({query,key,first:hits[0].chunk.key,distance:hits[index].distance,
        rank:index+1,bm25:lexical<0?null:lexical+1})
    }
    console.table(rows)
    writeFileSync('.local/probe.json',JSON.stringify({fingerprint,rows},null,2))
  } finally { await engine.close() }
} finally { db.close() }
