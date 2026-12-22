import { mkdirSync, writeFileSync } from 'node:fs'
import { openEncoder } from '../../encoder/runtime.mjs'
import { readableChunks } from '../../src/chunks.ts'
import { team } from '../../src/library.ts'
import { openVectors, embedScope, fingerprint, nearest, settings } from '../../src/vector.ts'
import { prepareCorpus, audit } from './corpus.ts'
import assert from 'node:assert/strict'

const [mode='search',...words] = process.argv.slice(2)
const query = words.join(' ') || '回调样本由谁负责，什么时候交？'
const elapsed = (t:number) => Math.round((performance.now()-t)*10)/10
const start = performance.now()
mkdirSync('.local',{recursive:true})
const db = openVectors('.local/semantic.sqlite')
try {
  if (!['doctor','build','search','check'].includes(mode)) throw Error('请选择 doctor、build、search 或 check')
  const engine = await openEncoder()
  try {
    const setup = {platform:process.platform,arch:process.arch,node:process.version,sqlite:process.versions.sqlite,
      extension:db.prepare('SELECT vec_version() AS v').get()?.v,bytes:engine.bytes,
      settings,fingerprint,loadMs:elapsed(start),intraOp:4,interOp:1}
    console.log('模型',settings.card.repo,fingerprint,'加载含校验 ms',setup.loadMs)
    let details:unknown
    if (mode==='doctor') {
      const {values:vector} = await engine.encode('本地回调')
      const norm = Math.hypot(...vector)
      assert.equal(vector.length,512)
      assert.ok(Math.abs(norm-1)<1e-4)
      await assert.rejects(engine.encode('样'.repeat(520)),/512/)
      details = {norm,length:vector.length,first:[...vector.slice(0,4)]}
      console.log(setup.extension,details)
    } else if (mode==='build') {
      await prepareCorpus(db)
      const t = performance.now()
      const pay = await embedScope(db,team,engine.encode)
      const ops = await embedScope(db,audit,engine.encode)
      details = {pay,ops,buildMs:elapsed(t)}
      console.log(details)
    } else {
      if (!db.prepare("SELECT name FROM sqlite_schema WHERE name='chunks'").get()) {
        throw Error('请先执行 npm run vector -- build')
      }
      const t = performance.now()
      const vector = await engine.encode(query)
      const encodeMs = elapsed(t)
      const tick = performance.now()
      const hits = nearest(db,team,vector,5)
      const searchMs = elapsed(tick)
      assert.ok(hits.every(hit=>!['COPY','OTHER'].includes(hit.chunk.id)))
      console.log(query,'编码 ms',encodeMs,'检索 ms',searchMs)
      console.table(hits.map(h => ({key:h.chunk.key,distance:h.distance,text:h.chunk.text})))
      const first = hits[0]
      if (!first) throw Error('当前范围没有可回读的向量')
      const row = db.prepare('SELECT value FROM embeddings WHERE key=?').get(first.chunk.key)
      assert.ok(row?.value instanceof Uint8Array)
      const stored = new Float32Array(Uint8Array.from(row.value).buffer)
      const dot = stored.reduce((sum,x,i) => sum+x*vector.values[i],0)
      const manual = 1-dot/(Math.hypot(...stored)*Math.hypot(...vector.values))
      assert.ok(Math.abs(manual-first.distance)<1e-5)
      console.log('第一名距离复算',manual)
      details = {query,encodeMs,searchMs,hits,manual}
      if (mode==='check') {
        // 在当前连接临时演练，回滚后读者可以继续检索。
        db.exec('SAVEPOINT rehearsal')
        try {
          const all = nearest(db,team,vector,100)
          assert.ok(all.some(hit=>hit.chunk.key==='MIN:1:2:line:61:90'))
          const other = nearest(db,audit,vector,100)
          assert.ok(other.some(hit=>hit.chunk.id==='OTHER'))
          assert.throws(() => nearest(db,team,{...vector,values:vector.values.slice(1)},5),/维度/)
          db.exec("UPDATE embeddings SET model='incompatible'")
          assert.throws(() => nearest(db,team,vector,5),/重建/)
          db.exec('ROLLBACK TO rehearsal')
          db.exec("UPDATE sources SET active=0 WHERE id='MIN'")
          const after = nearest(db,team,vector,100)
          assert.ok(after.every(hit => hit.chunk.id!=='MIN'))
          assert.equal(after.length,readableChunks(db,team,'line').length)
          assert.ok(after.length>0)
          details = {query,encodeMs,searchMs,hits,manual,other:other.map(h=>h.chunk.key),
            before:all.length,after:after.map(h=>h.chunk.key)}
          console.log('撤权前后',all.length,after.length,'维度与模型混查已拒绝')
        } finally { db.exec('ROLLBACK TO rehearsal; RELEASE rehearsal') }
      }
    }
    const peakKiB = process.resourceUsage().maxRSS
    writeFileSync('.local/vector-'+mode+'.json',JSON.stringify({setup,details,peakKiB},null,2))
    console.log('进程峰值 KiB',peakKiB)
  } finally { await engine.close() }
} finally { db.close() }
