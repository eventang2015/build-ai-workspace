import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { holdStart } from './race.mjs'

test('父进程只放行，不提交。读事务尚在时能让出写入位置',()=>{
  mkdirSync('.local',{recursive:true})
  const path=join(mkdtempSync('.local/gate-'),'start.sqlite')
  const reader=new DatabaseSync(path)
  const writer=new DatabaseSync(path)
  let gate
  try {
    reader.exec('PRAGMA journal_mode=DELETE; CREATE TABLE sample(id INTEGER PRIMARY KEY) STRICT')
    reader.exec('INSERT INTO sample VALUES(1)')
    gate=holdStart(path)
    reader.exec('BEGIN')
    assert.equal(reader.prepare('SELECT id FROM sample').get().id,1)
    assert.throws(()=>writer.exec('BEGIN IMMEDIATE'),e=>e.errcode===5)
    gate.release()
    assert.ok(reader.isTransaction)
    writer.exec('BEGIN IMMEDIATE')
    reader.exec('ROLLBACK')
    writer.exec('INSERT INTO sample VALUES(2); COMMIT')
    assert.equal(reader.prepare('SELECT count(*) AS n FROM sample').get().n,2)
  } finally {
    gate?.close()
    writer.close()
    reader.close()
  }
})
