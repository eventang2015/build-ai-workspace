import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { replay, scorer, byRule } from '../src/rerank.ts'
import { openVectors } from '../src/vector.ts'
import { readableChunks } from '../src/chunks.ts'
import { team } from '../src/library.ts'
import { current, expected, prepareRankCorpus, query } from '../lessons/033/sample.ts'

type Row = {key:string,version:number,text:string,valid:boolean,logit:number}
type Batch = {removed:boolean,snapshot:string,rows:Row[]}

test('033 重建原文后复算两组实测分数，拒绝多项、缺项、换版和跨组借用',async () => {
  const record = JSON.parse(readFileSync('lessons/033/scores.json','utf8'))
  assert.deepEqual(record.scorer,scorer)
  assert.equal(record.query,query)
  const groups:Batch[] = record.results
  assert.deepEqual(groups.map(g=>g.removed),[false,true])
  const db = openVectors(':memory:')
  try {
    await prepareRankCorpus(db)
    for (const group of groups) {
      if (group.removed) db.exec("UPDATE sources SET active=0 WHERE id='MIN'")
      const visible = readableChunks(db,team,'line')
      assert.equal(group.rows.length,5)
      const candidates = group.rows.map(row=>{
        const chunk = visible.find(d=>d.key===row.key)
        assert.ok(chunk)
        return {chunk,score:0}
      })
      const model = replay(query,candidates,current,group)
      const rules = byRule(query,candidates,current)
      assert.deepEqual(model.map(r=>r.key).sort(),group.rows.map(r=>r.key).sort())
      assert.equal(model.some(r=>r.key===expected),!group.removed)
      assert.equal(rules.some(r=>r.key===expected),!group.removed)
      if (!group.removed) assert.equal(rules[0].key,expected)
      for (const [i,r] of model.entries()) {
        assert.ok(Number.isFinite(r.logit))
        assert.ok(r.score>=0 && r.score<=1)
        if (i) assert.ok(model[i-1].logit>=r.logit)
      }
      const change = (fields:Partial<Row>)=>({...group,rows:[{...group.rows[0],...fields},...group.rows.slice(1)]})
      const run = (g:Batch)=>replay(query,candidates,current,g)
      assert.throws(()=>run(change({key:'UNLISTED'})),/身份/)
      assert.throws(()=>run(change({version:9})),/身份/)
      assert.throws(()=>run(change({text:'被替换'})),/正文/)
      assert.throws(()=>run(change({logit:NaN})),/分数/)
      assert.throws(()=>run({...group,rows:group.rows.slice(1)}),/数量/)
      assert.throws(()=>run({...group,rows:[...group.rows,group.rows[0]]}),/重复/)
      assert.throws(()=>run(groups[group.removed?0:1]),/候选版本/)
      assert.throws(()=>replay('CS-7',candidates,current,group),/候选版本/)
    }
  } finally { db.close() }
})
