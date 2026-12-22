import type { Chunk } from './chunks.ts'

export function terms(input:string) {
  // 词典按长词在前排列，剩余汉字单字回退。编号保持为一个词。
  return input.toLowerCase().match(/[a-z]+-\d+|[a-z]+|\d+|脱敏|回调|样本|测试组|产品组|提供|负责|退款|状态|交付|参会|名单|\p{Script=Han}/gu) ?? []
}

export function indexBM25(docs:Chunk[]) {
  const postings = new Map<string,Map<number,number>>()
  const lengths = docs.map((doc,i) => {
    const tokens = terms(doc.text)
    for (const term of tokens) {
      const rows = postings.get(term) ?? new Map<number,number>()
      rows.set(i,(rows.get(i) ?? 0)+1)
      postings.set(term,rows)
    }
    return tokens.length
  })
  const average = lengths.reduce((a,b) => a+b,0) / (docs.length || 1)
  return function search(query:string) {
    const scores = new Map<number,number>()
    for (const term of new Set(terms(query))) {
      const rows = postings.get(term)
      if (!rows) continue
      const idf = Math.log(1 + (docs.length-rows.size+0.5)/(rows.size+0.5))
      const k = 1.2, b = 0.75
      for (const [i,tf] of rows) {
        const norm = 1-b + b*lengths[i]/average
        const score = idf*tf*(k+1)/(tf+k*norm)
        scores.set(i,(scores.get(i) ?? 0)+score)
      }
    }
    return Array.from(scores,([i,score]) => ({chunk:docs[i],score}))
      .sort((a,b) => b.score-a.score || (a.chunk.key<b.chunk.key ? -1 : a.chunk.key>b.chunk.key ? 1 : 0))
  }
}
