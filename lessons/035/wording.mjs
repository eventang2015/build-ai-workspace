import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { openEncoder } from '../../encoder/runtime.mjs'
import { selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { openVectors, embedScope } from '../../src/vector.ts'
import { team } from '../../src/library.ts'
import { stage, publish } from '../../src/revisions.ts'
import { search, locate } from '../../src/indexed.ts'
import { binding } from '../../src/handoff.ts'
import { enrich } from '../../src/retrieval.ts'
import { prepareRankCorpus } from '../033/sample.ts'

const original = readFileSync(new URL('amended.md',import.meta.url),'utf8')
const db = openVectors(':memory:')
try {
  await prepareRankCorpus(db)
  const encoder = await openEncoder()
  try {
    await embedScope(db,team,encoder.encode)
    await withModel(selectModel(),async () => {
      for (const [version,word] of [[2,'须在'],[3,'应在']]) {
        stage(db,'MIN','correct','amended.md',Buffer.from(original.replace('须在',word)))
        const published = await publish(db,'MIN',encoder.encode)
        assert.equal(published.version,version)
        const {keys} = await search(db,encoder.encode)
        const key = keys.find(k=>k.startsWith('MIN:'+version+':') &&
          locate(db,k)?.text.includes('验证组'+word))
        console.log({version,keys})
        assert.ok(key,'未命中新约定，先查候选')
        const {text} = locate(db,key)
        const fields = binding({id:'M1',project:'PAY',text:text.trim()})
        const report = await enrich(db,'阻塞编号：PAY-103',keys)
        const input = report.messages.at(-1).content
        console.log({text,fields,input,raw:report.raw,errors:report.errors,markdown:report.markdown})
        if (version === 2) {
          assert.equal(report.key,key)
          assert.ok(input.includes(text.trim()))
          assert.ok(report.markdown.includes('[M1] '+key))
          assert.match(report.markdown,/验证组 · 期限：12月26日前/)
        } else {
          assert.equal(fields.source,'无')
          assert.ok(input.endsWith('原文：无'))
          assert.equal(report.key,undefined)
          assert.doesNotMatch(report.markdown,/M1/)
          assert.match(report.markdown,/责任：未核实 · 期限：未核实/)
        }
      }
    })
  } finally { await encoder.close() }
} finally { db.close() }
