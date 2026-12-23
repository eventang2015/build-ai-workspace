import assert from 'node:assert/strict'
import { openPreferences, saveOrder } from '../../src/preferences.ts'
import { personalized } from '../../src/personalized.ts'
import { openVectors } from '../../src/vector.ts'
import { prepareRankCorpus, expected } from '../033/sample.ts'
import { revoke } from '../../src/revisions.ts'
import { enrich } from '../../src/retrieval.ts'
import observed from '../030/observed.json' with {type:'json'}

const lin = {user:'林',project:'PAY'}
const grid = []
for (const saved of [false,true]) {
  const prefs = openPreferences(':memory:')
  const db = openVectors(':memory:')
  try {
    await prepareRankCorpus(db)
    if (saved) saveOrder(prefs,lin,'risk','确认')
    const run = () => enrich(db,observed.markdown,[expected],async()=>observed.results[0].report.raw)
    for (const denied of [false,true]) {
      if (denied) revoke(db,'MIN')
      const {markdown} = await personalized(prefs,lin,run)
      const first = markdown.split('\n')[1].split('：')[0]
      const due = markdown.match(/期限：(\S+)/)?.[1]
      const source = markdown.includes('[M1] '+expected)
      grid.push({saved,denied,first,due,source})
      assert.equal(first,saved?'阻塞编号':'完成数')
      assert.equal(due,denied?'未核实':'12月22日前')
      assert.equal(source,!denied)
      assert.ok(markdown.includes('PAY-103'))
      if (denied) assert.doesNotMatch(markdown,/M1|测试组|22日/)
    }
  } finally { db.close(); prefs.close() }
}
console.table(grid)
