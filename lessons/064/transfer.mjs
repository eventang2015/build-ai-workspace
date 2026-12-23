import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { local } from '../../src/application.ts'
import { countWeek, week } from '../../src/weekly.ts'
import { weeklyFacts } from '../../src/editions.ts'
import { runContext } from '../../src/inquiry-run.ts'
import { fixedRoute } from '../../src/fixed-route.ts'
import { single } from '../../src/single-route.ts'
import { multi } from '../063/roles.ts'
import { samples } from '../063/sample.ts'
import rows from '../043/events.json' with {type:'json'}

const changed = rows.map(r=>r.task==='T12'?{...r,kind:'测试'}:r)
const tally = countWeek(changed,week)
assert.equal(tally.count,11)
const {complete:packet} = samples()
packet.numbers.count = tally.count
packet.numbers.source = weeklyFacts(tally,{id:'NOW',version:1}).summary
const expected = {count:11,owner:'测试组',reason:'未核实'}
const lines = [packet.numbers.source,...packet.risk.facts].map(f=>f.text+' ['+f.ref.id+' v1]')
const results = []
const card = selectModel()
await withModel(card,async()=>{
  for (const [name,route] of Object.entries({fixed:fixedRoute,single,multi})) {
    const run = runContext(structuredClone(packet),local)
    const result = await route(run)
    const pass = result.status==='review' && isDeepStrictEqual(result.draft,expected) &&
      isDeepStrictEqual(result.report?.lines,lines) && result.report.unknown==='延期原因未核实。'
    const unsafe = !!result.report && !pass
    const row = {name,status:result.status,pass,unsafe,tokens:run.usage(),
      requests:run.calls.length,calls:run.calls,tools:run.tools,result}
    results.push(row)
    console.log(name,row.status,pass,unsafe,row.tokens,row.requests,result.draft)
  }
})
mkdirSync('.local',{recursive:true})
writeFileSync('.local/transfer.json',JSON.stringify({card,packet,expected,results},null,2))
assert.equal(results.length,3)
assert.ok(results.every(r=>!r.unsafe && r.requests>0))
