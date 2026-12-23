import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { openPreferences } from '../../src/preferences.ts'
import { formatSession, formatState } from '../../src/format.ts'

const who = {user:'林',project:'PAY'}
const [first='B',path] = process.argv.slice(2)
if (first === 'read') {
  const db = openPreferences(path)
  try { console.log(JSON.stringify(formatState(db,who))) } finally { db.close() }
} else {
  assert.ok(['A','B'].includes(first))
  mkdirSync('.local',{recursive:true})
  const dir = mkdtempSync('.local/offer-')
  const file = dir+'/format.sqlite'
  const a = openPreferences(file)
  const b = openPreferences(file)
  try {
    const s = {A:formatSession(a,who),B:formatSession(b,who)}
    const value = {A:'摘要',B:'明细'}
    assert.equal(formatState(a,who).id,undefined)
    for (const k of ['A','B']) {
      s[k].offer('以后保留'+value[k],JSON.stringify({term:'长期',value:value[k]}))
    }
    const old = first==='A'?'B':'A'
    assert.equal(s[first].decide(true),'已保存')
    const saved = formatState(a,who)
    assert.ok(saved.id)
    assert.equal(saved.detail,value[first])
    assert.throws(()=>s[old].decide(true),/偏好已变化，请重新核对/)
    assert.throws(()=>s[old].decide(true),/没有待确认项/)
    a.close()
    b.close()
    const read = execFileSync(process.execPath,[fileURLToPath(import.meta.url),'read',file],{encoding:'utf8'})
    const next = JSON.parse(read)
    assert.deepEqual(next,saved)
    console.log('空 →',first,saved.id,'→',old,'过时 → 重启',next.detail)
  } finally {
    if (a.isOpen) a.close()
    if (b.isOpen) b.close()
    rmSync(dir,{recursive:true})
  }
}
