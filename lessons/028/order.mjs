import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { openLibrary, saveSources, readablePages, team } from '../../src/library.ts'

const db=openLibrary(':memory:')
function add(version,pages) {
  const source={...team,id:'X',file:'exercise.pdf',version}
  // 手填页样本的指纹仅用于此对照，实际导入以文件原字节为准。
  const hash=createHash('sha256').update(JSON.stringify(pages)).digest('hex')
  saveSources(db,[{source,pages,hash}])
}
function compare() {
  const correct=readablePages(db,team).map(p=>[p.version,p.page])
  // 只在单档案教学库中故意选错版本范围。
  const bad=db.prepare("SELECT version,page FROM pages WHERE id='X' AND status='ready' AND version=(SELECT max(version) FROM pages WHERE id='X' AND status='ready') ORDER BY page").all()
  console.log('先选最新版',correct,'先过滤空页',bad)
  return {correct,bad}
}
try {
  add(1,['交样会','周五交'])
  assert.deepEqual(compare().correct,[[1,1],[1,2]])
  add(2,['',''])
  const result=compare()
  assert.deepEqual(result.correct,[])
  assert.deepEqual(result.bad.map(r=>r.version),[1,1])
  add(3,['交样会已改期',''])
  assert.deepEqual(compare().correct,[[3,1]])
} finally {db.close()}
