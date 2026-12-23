import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import matrix from './matrix.json' with {type:'json'}

const {checks} = JSON.parse(readFileSync('.local/access.json','utf8'))
assert.equal(checks.length,18)
for (const row of matrix) {
  for (const [index,act] of ['read','review','export'].entries()) {
    const found = checks.filter(r=>r.phase===row.phase && r.account===row.account && r.act===act)
    assert.equal(found.length,1)
    const {status,decision} = found[0]
    assert.equal(status,row[act])
    assert.equal(decision.reason,row.reasons[index])
    if (row.phase==='department' && act==='read') {
      assert.ok(decision.matches.some(m=>m.kind==='user' && m.effect==='allow'))
      assert.ok(decision.matches.some(m=>m.kind==='department' && m.effect==='deny'))
      console.log('管理员核对',decision.matches)
    }
    if ((row.phase==='department' && act==='read') ||
        (row.phase==='clearance' && act!=='review')) {
      assert.equal(status,403)
      console.log('本机诊断',row.account,act,status,decision.reason)
    }
  }
}
