import { mkdirSync, writeFileSync } from 'node:fs'
import { withModel } from '../../scripts/session.ts'
import { build, selectModel } from '../../scripts/local.ts'
import { complete } from '../../src/model.ts'
import { team } from '../../src/library.ts'
import { readableChunks } from '../../src/chunks.ts'
import { openEncoder } from '../../encoder/runtime.mjs'
import { embedScope, openVectors, fingerprint } from '../../src/vector.ts'
import { hybrid } from '../../src/hybrid.ts'
import { current, prepareRankCorpus } from '../033/sample.ts'
import { methods, k, questions, prompt, rank, schema, evaluate, type Trial } from './score.ts'

async function retrieveAll() {
  const db = openVectors(':memory:')
  try {
    await prepareRankCorpus(db)
    const docs = readableChunks(db,team,'line')
    const engine = await openEncoder()
    try {
      await embedScope(db,team,engine.encode)
      const lists = []
      for (const q of questions) {
        const {words,vectors} = await hybrid(db,team,q.question,engine.encode,5)
        lists.push({id:q.id,words:words.map(r=>r.chunk.key),vectors:vectors.map(r=>r.chunk.key)})
      }
      return {docs,lists}
    } finally { await engine.close() }
  } finally { db.close() }
}

mkdirSync('.local',{recursive:true})
const start = performance.now()
const {docs,lists} = await retrieveAll()
const retrieveMs = Math.round(performance.now()-start)
const trial:Trial = {mode:'local',card:selectModel(),build,readyMs:0,retrieveMs,fingerprint,k,
  questions,docs,lists,answers:[]}
await withModel(trial.card,async readyMs => {
  trial.readyMs = readyMs
  for (const [i,q] of questions.entries()) {
    const rankings = rank(q.question,docs,lists[i])
    for (const method of methods) {
      const top = rankings[method].slice(0,k)
      const messages = prompt(q.question,top.filter(current))
      const t = performance.now()
      const answer = await complete(messages,{schema,maxTokens:128})
      const ms = Math.round(performance.now()-t)
      trial.answers.push({id:q.id,method,top:top.map(doc=>doc.key),messages,...answer,ms})
      console.log(q.id,method,answer.content,ms)
    }
  }
})
writeFileSync('.local/retrieval.json',JSON.stringify(trial,null,2)+'\n')
console.table(evaluate(trial))
