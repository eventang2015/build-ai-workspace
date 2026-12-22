import type { DatabaseSync } from 'node:sqlite'
import type { Scope } from './library.ts'
import { readableChunks, type Chunk } from './chunks.ts'
import { indexBM25 } from './bm25.ts'
import { nearest } from './vector.ts'

type Rank = {chunk:Chunk,lexical:number|null,semantic:number|null,score:number}

export function fuse(visible:Chunk[],words:string[],vectors:string[]) {
  const allowed = new Map(visible.map(doc=>[doc.key,doc]))
  const result = new Map<string,Rank>()
  function add(keys:string[],channel:'lexical'|'semantic') {
    let rank = 0
    for (const key of keys) {
      const chunk = allowed.get(key)
      if (!chunk) continue
      const item = result.get(key) ?? {chunk,lexical:null,semantic:null,score:0}
      if (item[channel]!==null) continue
      rank++
      item[channel] = rank
      item.score += 1/(60+rank)
      result.set(key,item)
    }
  }
  add(words,'lexical')
  add(vectors,'semantic')
  return [...result.values()].sort((a,b) =>
    b.score-a.score || (a.chunk.key<b.chunk.key ? -1 : a.chunk.key>b.chunk.key ? 1 : 0))
}

export async function hybrid(db:DatabaseSync,scope:Scope,query:string,
  encode:(text:string)=>Promise<Parameters<typeof nearest>[2]>,depth=5) {
  if (!Number.isSafeInteger(depth) || depth<1) throw Error('候选深度无效')
  const vector = await encode(query)
  db.exec('SAVEPOINT hybrid_read')
  try {
    const docs = readableChunks(db,scope,'line')
    const words = indexBM25(docs)(query).slice(0,depth)
    const vectors = nearest(db,scope,vector,depth)
    const ranking = fuse(docs,words.map(r=>r.chunk.key),vectors.map(r=>r.chunk.key))
    const overlap = ranking.filter(r=>r.lexical!==null && r.semantic!==null).map(r=>r.chunk.key)
    return {words,vectors,ranking,overlap}
  } finally { db.exec('RELEASE hybrid_read') }
}
