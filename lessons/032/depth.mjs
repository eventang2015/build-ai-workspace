import assert from 'node:assert/strict'
import { fuse } from '../../src/hybrid.ts'
const docs=['A','B','C'].map(key=>({key}))
for (const [words,vectors,order] of [
  ['AB','BC','BAC'],['A','BC','ABC'],['AB','B','BA']
]) {
  const ranked=fuse(docs,[...words],[...vectors])
  console.log('词面',words,'语义',vectors)
  console.table(ranked.map(({chunk,...r})=>({key:chunk.key,...r})))
  assert.equal(ranked.map(r=>r.chunk.key).join(''),order)
}
