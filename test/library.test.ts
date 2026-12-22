import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { openLibrary, parseSource, saveSources, importSamples, readablePages, team } from '../src/library.ts'
import sources from '../lessons/028/sources.json' with {type:'json'}
import passages from '../lessons/027/passages.json' with {type:'json'}

test('028 重新打开库，重复导入不重建身份，同文副本隔离，扫描件不可查',async () => {
  mkdirSync('.local',{recursive:true})
  const path = mkdtempSync('.local/db-test-') + '/library.sqlite'
  const first = openLibrary(path)
  try { await importSamples(first,sources) } finally { first.close() }
  const db = openLibrary(path)
  try {
    await importSamples(db,sources)
    assert.equal(db.prepare('SELECT count(*) AS n FROM pages').get()?.n,5)
    const rows = readablePages(db,team)
    assert.deepEqual(rows.map(r => r.id),['MIN','MIN','REQ'])
    const other = readablePages(db,{project:'OPS',audience:'audit'})
    assert.deepEqual(other.map(r => r.id),['COPY'])
    assert.equal(rows[2].hash,other[0].hash)
    assert.deepEqual(readablePages(db,{project:'PAY',audience:'audit'}),[])
    assert.ok(rows[0].body.includes(passages[1].text))
    assert.ok(rows[1].body.includes(passages[0].text))
    assert.equal(rows[1].page,2)
    const scan = db.prepare("SELECT status,body FROM pages WHERE id='IMG'").get()
    assert.equal(scan?.status,'pending')
    assert.equal(scan.body,'')
    db.exec("UPDATE sources SET active=0 WHERE id='REQ'")
    await importSamples(db,[sources[0]])
    assert.equal(readablePages(db,team).length,2)
    assert.equal(readablePages(db,{project:'OPS',audience:'audit'}).length,1)
  } finally { db.close() }
})
test('028 同版冲突整批回滚，新版不可读时不能偷偷退到旧正文',async () => {
  const db = openLibrary(':memory:')
  try {
    const src = sources[0]
    const a = await parseSource(src,Buffer.from('合同 A'))
    const b = await parseSource(src,Buffer.from('合同 B'))
    saveSources(db,[a])
    assert.throws(() => saveSources(db,[{...a,source:{...src,id:'NEW'}},b]),/同版本内容冲突/)
    assert.equal(db.prepare("SELECT id FROM sources WHERE id='NEW'").get(),undefined)
    assert.throws(() => saveSources(db,[{...a,source:{...src,audience:'all'}}]),/归属冲突/)
    assert.equal(readablePages(db,team)[0].body,'合同 A')
    saveSources(db,[await parseSource({...src,version:2},Buffer.from(' '))])
    assert.deepEqual(readablePages(db,team),[])
    assert.equal(db.prepare('SELECT count(*) AS n FROM versions').get()?.n,2)
    await assert.rejects(importSamples(db,[{...src,file:'../other.md'}]),/样本文件名无效/)
  } finally { db.close() }
})
