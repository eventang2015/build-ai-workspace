import assert from 'node:assert/strict'
import { openVectors, blob, fingerprint } from '../../src/vector.ts'
import { remember, recall } from '../../src/semantic.ts'
import { expected } from '../033/sample.ts'
import { seed, lin, chen, query, time, day } from './sample.ts'

const vector = (x,y) => async () => ({
  model:fingerprint,values:Float32Array.of(x,y,...Array(510).fill(0))
})
const close = vector(1,0)
const farther = vector(0.8,0.6)
const limit = 2
const db = openVectors(':memory:')
try {
  const ids = await seed(db,farther)
  // 增加陈自己的事实指针，再把三条范围外记录的距离固定为零。
  await remember(db,chen,{kind:'fact',ref:expected},time+day,close)
  const changes = db.prepare('UPDATE memory_vectors SET value=? WHERE user<>? OR project<>?')
    .run(blob(await close()),lin.user,lin.project).changes
  assert.equal(changes,3)
  const unsafeCount = db.prepare(
    'SELECT count(*) AS n FROM (SELECT user,project FROM memory_vectors '+
    'WHERE expires>? ORDER BY vec_distance_cosine(value,?),id LIMIT ?) WHERE user=? AND project=?'
  ).get(time,blob(await close()),limit,lin.user,lin.project).n
  const allowed = await recall(db,lin,query,close,()=>time)
  const visible = allowed.ids.slice(0,limit)
  const next = await recall(db,lin,query,close,()=>time+day)
  console.log({unsafeCount,visible:visible.length,afterExpiry:next.ids.length})
  assert.equal(unsafeCount,0)
  assert.deepEqual(visible.sort(),[ids.author,ids.fact].sort())
  assert.deepEqual(next.ids,[ids.author])
} finally { db.close() }
