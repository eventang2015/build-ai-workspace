import type { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { prepareCorpus } from '../031/corpus.ts'
import { parseSource, saveSources, team } from '../../src/library.ts'
import { buildChunks, type Chunk } from '../../src/chunks.ts'
import { embedScope, openVectors } from '../../src/vector.ts'
import { hybrid } from '../../src/hybrid.ts'
import { openEncoder } from '../../encoder/runtime.mjs'
import sources from './source-state.json' with {type:'json'}

export const query = 'PAY-103 的脱敏回调样本最迟哪天由哪个部门提交？'
export const expected = 'MIN:1:2:line:61:90'
export const current = (doc:Chunk) => sources.some(s=>
  s.id===doc.id && s.version===doc.version && s.state==='current')

export async function prepareRankCorpus(db:DatabaseSync) {
  await prepareCorpus(db)
  const file = 'history.md'
  saveSources(db,[await parseSource({...team,id:'HISTORY',version:1,file},
    readFileSync(new URL(file,import.meta.url)))])
  buildChunks(db,team,'line')
}

export async function batches() {
  const db = openVectors(':memory:')
  try {
    await prepareRankCorpus(db)
    const encoder = await openEncoder()
    try {
      await embedScope(db,team,encoder.encode)
      const results = []
      for (const removed of [false,true]) {
        if (removed) db.exec("UPDATE sources SET active=0 WHERE id='MIN'")
        const {ranking} = await hybrid(db,team,query,encoder.encode,5)
        const items = ranking.slice(0,5)
        const recall = items.some(r=>r.chunk.key===expected)
        results.push({removed,recall,total:ranking.length,items})
      }
      return results
    } finally { await encoder.close() }
  } finally { db.close() }
}
