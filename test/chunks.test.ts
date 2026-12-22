import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { openLibrary, parseSource, saveSources, team } from '../src/library.ts'
import { buildChunks, readableChunks, sections, windows } from '../src/chunks.ts'

const source = {...team,id:'BRIEF',version:1,file:'brief.md'}
const bytes = readFileSync(new URL('../lessons/029/brief.md',import.meta.url))
test('029 定长切断，重叠多复制 88，按标题保留原文和页码',async () => {
  const db = openLibrary(':memory:')
  try {
    const record = await parseSource(source,bytes)
    saveSources(db,[record])
    for (const mode of ['fixed','overlap','heading'] as const) {
      buildChunks(db,team,mode)
      buildChunks(db,team,mode)
      const parts = readableChunks(db,team,mode)
      const total = parts.reduce((n,p) => n+p.text.length,0)
      assert.equal(total,mode==='overlap'?198:110)
      const hit = parts.filter(p => p.text.includes('PAY-103') && p.text.includes('测试组负责。须在12月22日前交付。'))
      assert.equal(hit.length,mode==='fixed'?0:1)
      for (const p of parts) assert.equal(p.text,record.pages[p.page-1].slice(p.start,p.end))
    }
    const a = readableChunks(db,team,'heading','BRIEF:1:1:heading:7:48')[0]
    const b = readableChunks(db,team,'heading','BRIEF:1:2:heading:7:46')[0]
    assert.equal(a.path,'联调交接 / 交样')
    assert.equal(b.path,'退款交接 / 交样')
    assert.match(a.text,/测试组/)
    assert.match(b.text,/财务组/)
    assert.deepEqual(readableChunks(db,{...team,project:'OPS'},'heading',a.key),[])
    saveSources(db,[await parseSource({...source,version:2},bytes)])
    buildChunks(db,team,'heading')
    assert.deepEqual(readableChunks(db,team,'heading',a.key),[])
    assert.equal(readableChunks(db,team,'heading')[1].version,2)
    db.exec("UPDATE chunks SET text='伪造' WHERE version=2")
    assert.throws(() => readableChunks(db,team,'heading'),/与原文不符/)
    db.exec("UPDATE sources SET active=0")
    assert.deepEqual(readableChunks(db,team,'heading'),[])
  } finally { db.close() }
})

test('029 迁移到客服，两处同名审批，表情和换行占用位置',() => {
  const s = '# 客服📦\r\n## 审批\r\n店长。\r\n## 审批\r\n主管。'
  const parts = sections(s)
  assert.equal(parts[1].path,parts[2].path)
  assert.notEqual(parts[1].start,parts[2].start)
  assert.equal(parts[1].start,8)
  assert.equal(parts[2].start,20)
  assert.equal(parts.map(p => p.text).join(''),s)
  assert.equal(windows(s,5,0).map(p=>p.text).join(''),s)
  for (const p of windows(s,2,1)) assert.doesNotMatch(p.text,/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/)
  assert.throws(() => windows(s,5,5),/参数/)
  assert.throws(() => windows(s,5,-1),/参数/)
})
