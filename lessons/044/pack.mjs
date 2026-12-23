import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { author, seed } from './sample.ts'
import { openSnapshot, permission } from '../../src/snapshot.ts'
import { fit, reserve } from '../../src/context-window.ts'
import { assemble } from '../../src/budget.ts'
import { measureChat } from '../../src/tokenizer.ts'
import { withModel } from '../../scripts/session.ts'
import { selectModel } from '../../scripts/local.ts'

async function lab(counter) {
  const db = new DatabaseSync(':memory:')
  let calls = 0
  const measure = async messages => {
    calls++
    return counter(messages)
  }
  function read() {
    const snap = openSnapshot(db,author,'C51')
    const {id,version,body} = snap.sources.find(s=>s.id==='MIN')
    return {system:{role:'system',content:'按历史原文回答，保留日期与来源。'},
      history:[],question:{role:'user',content:JSON.stringify({
        任务:'当时的交样承诺是什么？',快照:snap.id,id,version,body
      })}}
  }
  try {
    seed(db)
    const h = await measure(assemble(read()))
    const limit = h+reserve
    const small = await fit(read(),[],'budget',limit-1,measure)
    assert.match(small.error,/必需证据放不下/)
    console.log(limit-1,small.error)
    const turn = read()
    const exact = await fit(turn,[],'budget',limit,measure)
    assert.equal(exact.tokens,h)
    const content = assemble(turn,exact.history).at(-1).content
    const source = JSON.parse(content)
    assert.equal(source.id,'MIN')
    assert.equal(source.version,1)
    assert.match(source.body,/测试组须在12月22日前/)
    console.log(limit,'完整装入',content)
    permission(db,author,'MIN',1,false)
    const before = calls
    await assert.rejects(async()=>fit(read(),[],'budget',limit,measure),/未获准读取证据/)
    assert.equal(calls,before)
    console.log('撤权后停止，新增计数次数',calls-before)
  } finally { db.close() }
}
if (process.argv.includes('--local')) await withModel(selectModel(),()=>lab(measureChat))
else await lab(messages=>messages.reduce((total,m)=>total+[...m.content].length,0))
