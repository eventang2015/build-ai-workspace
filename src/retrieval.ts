import type { DatabaseSync } from 'node:sqlite'
import { team } from './library.ts'
import { readableChunks, type Chunk } from './chunks.ts'
import { indexBM25 } from './bm25.ts'
import { binding, supplement, type Passage } from './handoff.ts'

export const question = 'PAY-103 谁提供脱敏回调样本？'

export function retrieve(db:DatabaseSync) {
  const docs = readableChunks(db,team,'line')
  const search = indexBM25(docs)
  const exact = search('PAY-103')
  const top = search(question).slice(0,3)
  return {docs,exact,top}
}

export async function enrich(db:DatabaseSync,draft:string,keys:string[],
  ask?:Parameters<typeof supplement>[2],examples?:Parameters<typeof supplement>[3]) {
  let selected:{passage:Passage,chunk:Chunk}|undefined
  for (const key of keys.slice(0,3)) {
    const chunk = readableChunks(db,team,'line',key)[0]
    if (!chunk || chunk.id !== 'MIN') continue
    const passage = {id:'M1',project:team.project,text:chunk.text.trim()}
    if (binding(passage).source !== '无') {
      selected = {passage,chunk}
      break
    }
  }
  const report = await supplement(draft,selected?.passage,ask,examples)
  if (selected && !readableChunks(db,team,'line',selected.chunk.key).length) {
    throw Error('交付前引用已失效')
  }
  const citation = selected ? '\n[M1] ' + selected.chunk.key + ' ' + selected.passage.text : ''
  return {...report,key:selected?.chunk.key,markdown:report.markdown + citation}
}
