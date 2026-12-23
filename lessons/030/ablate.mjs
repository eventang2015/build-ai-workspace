import assert from 'node:assert/strict'
import { indexBM25, terms } from '../../src/bm25.ts'

for (const [a,b,winner] of [
  ['退款 状态 交付','退款 退款 交付','乙'],
  ['退款 状态','退款 状态 交付 样本','甲']
]) {
  const docs=[{key:'甲',text:a},{key:'乙',text:b}]
  const find=indexBM25(docs)
  const rank=find('退款')
  assert.deepEqual(rank,find('退款 退款'))
  assert.equal(rank[0].chunk.key,winner)
  console.table(rank.map(({chunk,score})=>{
    const tokens=terms(chunk.text)
    return {key:chunk.key,tokens:tokens.join('/'),length:tokens.length,
      tf:tokens.filter(t=>t==='退款').length,score}
  }))
}
