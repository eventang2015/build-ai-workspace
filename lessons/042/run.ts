import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { delay, instant, loadDictionary, lookup, ruleAt } from '../../src/terms.ts'

const db=new DatabaseSync(':memory:')
try {
  loadDictionary(db)
  const [action,arg,time,...extra]=process.argv.slice(2)
  if (extra.length) throw Error('参数过多')
  if (action==='define' && arg && !time) {
    const definition=lookup(db,'PAY',arg)
    if (!definition) throw Error('没有该术语')
    console.table([definition])
  } else if (action==='rule' && arg && time) {
    console.log(ruleAt(db,'PAY','T17',instant(arg),instant(time))??'当时尚无可查版本')
  } else if (action==='report' && arg && !time) {
    console.log(delay(db,'PAY','T17',instant(arg)))
  } else if (action===undefined) {
    console.table(db.prepare('SELECT term,meaning,authority FROM glossary WHERE project=? ORDER BY term').all('PAY'))
    const queries=[
      ['2026-12-17T11:40:00+08:00',null,0],
      ['2026-12-17T18:00:00+08:00',1,1],
      ['2026-12-18T11:00:00+08:00',2,1],
      ['2026-12-22T09:00:00+08:00',2,2]
    ] as const
    for(const [asOf,version,count] of queries) {
      const result=delay(db,'PAY','T17',instant(asOf))
      assert.equal(result.rule?.version??null,version)
      assert.equal(result.discussion?.length??0,count)
      assert.doesNotMatch(result.report,/导致|样本不足/)
      if(version) assert.match(result.report,/延期原因未核实/)
      console.log(asOf,result.report,'讨论条数',count)
    }
    console.log('TERMS PASS',queries.length)
  } else throw Error('请输入 define 术语、rule 生效时点 知悉时点 或 report 知悉时点')
} finally {db.close()}
