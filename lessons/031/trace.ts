import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { openVectors, nearest } from '../../src/vector.ts'
import { team } from '../../src/library.ts'
import { readableChunks } from '../../src/chunks.ts'
import { openEncoder } from '../../encoder/runtime.mjs'

const file = '.local/semantic.sqlite'
if (!existsSync(file)) throw Error('先用 npm run vector -- build 建库')
const db = openVectors(file)
const key = 'MIN:1:2:line:61:90'
try {
  const docs = readableChunks(db, team, 'line')
  const target = docs.find(c => c.key === key)
  if (!target) throw Error('找不到获准原文，先查来源版本、页与切法')
  assert.match(target.text, /PAY-103.*测试组.*22日/)
  console.log('原文', key, target.text)
  const model = await openEncoder()
  try {
    const query = await model.encode(process.argv[2] ?? 'PAY-103 的模拟回调该由谁按期交来？')
    const hits = nearest(db, team, query, docs.length)
    const rank = hits.findIndex(h => h.chunk.key === key) + 1
    assert.ok(rank > 0, '完整候选缺少标注原文')
    const hit = hits[rank - 1]
    assert.equal(hit.chunk.text, target.text)
    console.log('查询维度', query.values.length, '第一名', hits[0].chunk.key,
      '目标名次', rank, '前五找回', rank <= 5, '距离', hit.distance)
    // 仅在教学事务内停用来源，退出时恢复。
    db.exec('SAVEPOINT lesson31')
    try {
      db.exec("UPDATE sources SET active=0 WHERE id='MIN'")
      assert.equal(readableChunks(db, team, 'line', key).length, 0)
      assert.ok(nearest(db, team, query, docs.length).every(h => h.chunk.id !== 'MIN'))
    } finally { db.exec('ROLLBACK TO lesson31; RELEASE lesson31') }
    assert.equal(readableChunks(db, team, 'line', key)[0].text, target.text)
    console.log('TRACE PASS 撤回后不可见，回滚后原文相同')
  } finally { await model.close() }
} finally { db.close() }
