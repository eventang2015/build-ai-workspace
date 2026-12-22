import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { openVectors, embedScope, fingerprint, nearest } from '../src/vector.ts'
import { readableChunks, buildChunks } from '../src/chunks.ts'
import { team } from '../src/library.ts'
import { stage, publish, revoke } from '../src/revisions.ts'
import { locate } from '../src/indexed.ts'
import { enrich } from '../src/retrieval.ts'
import { prepareRankCorpus, expected } from '../lessons/033/sample.ts'
import observed from '../lessons/030/observed.json' with {type:'json'}

const unit = async () => ({model:fingerprint,values:Float32Array.of(1,...Array(511).fill(0))})
const amended = readFileSync('lessons/035/amended.md')
const req = 'REQ:1:1:line:59:91'
const bytes = readFileSync('lessons/028/samples/requirements.md')

test('035 写到一半失败，重启重做。旧向量保留但不可交付，同文更名也换位置',async t=>{
  mkdirSync('.local',{recursive:true})
  const temp = mkdtempSync('.local/revision-')
  const path = join(temp,'library.sqlite')
  let db = openVectors(path)
  t.after(()=>{if(db.isOpen)db.close();rmSync(temp,{recursive:true})})
  await prepareRankCorpus(db)
  await embedScope(db,team,unit)
  stage(db,'REQ','rename','renamed.md',bytes)
  stage(db,'MIN','correct','amended.md',amended)
  assert.ok(locate(db,req))
  assert.equal(locate(db,expected),undefined)
  db.exec(`CREATE TEMP TRIGGER interrupt BEFORE INSERT ON embeddings
    WHEN NEW.key LIKE 'MIN:2:2:%' BEGIN SELECT RAISE(ABORT,'模拟写入失败'); END`)
  await assert.rejects(publish(db,'MIN',unit),/模拟写入失败/)
  for (const table of ['versions','pages','chunks']) {
    assert.equal(db.prepare('SELECT 1 FROM '+table+' WHERE version=2').get(),undefined)
  }
  assert.equal(db.prepare("SELECT 1 FROM embeddings WHERE key LIKE 'MIN:2:%'").get(),undefined)
  db.close()
  db = openVectors(path)
  assert.equal(locate(db,expected),undefined)
  await publish(db,'MIN',unit)
  await publish(db,'REQ',unit)
  const current = readableChunks(db,team,'line').find(d=>d.id==='MIN' && d.text.includes('须在'))!
  assert.equal(current.page,2)
  assert.match(locate(db,current.key)!.label,/amended.md · v2/)
  assert.equal(locate(db,req),undefined)
  assert.equal(locate(db,req.replace('REQ:1','REQ:2'))!.file,'renamed.md')
  const hits = nearest(db,team,await unit(),100)
  for (const key of [expected,req]) {
    assert.ok(db.prepare('SELECT 1 FROM embeddings WHERE key=?').get(key))
    assert.equal(hits.some(h=>h.chunk.key===key),false)
  }
  await assert.rejects(publish(db,'MIN',unit),/待发布/)
})

test('035 构建中撤权，迟到的写入、旧榜和回答都要失效',async()=>{
  const db = openVectors(':memory:')
  try {
    await prepareRankCorpus(db)
    stage(db,'MIN','rename','renamed.pdf',readFileSync('lessons/028/samples/minutes.pdf'))
    await assert.rejects(publish(db,'MIN',async()=>{
      if (locate(db,expected)) revoke(db,'MIN')
      return unit()
    }),/来源不可用/)
    assert.equal(db.prepare("SELECT 1 FROM staged WHERE id='MIN'").get(),undefined)
    const result=await enrich(db,observed.markdown,[expected],async messages=>{
      assert.doesNotMatch(JSON.stringify(messages),/测试组|22日/)
      return observed.results[0].report.raw
    })
    assert.ok(result.errors.length)
    assert.match(result.markdown,/交样责任：未核实/)
    assert.ok(locate(db,req))
    assert.throws(()=>revoke(db,'COPY'),/不可用/)
  } finally { db.close() }
})

test('035 生成时收到更正，即使尚未发布也拒绝返回',async()=>{
  const db=openVectors(':memory:')
  try {
    await prepareRankCorpus(db)
    await assert.rejects(enrich(db,observed.markdown,[expected],async()=>{
      stage(db,'MIN','correct','amended.md',amended)
      return observed.results[0].report.raw
    }),/引用已失效/)
    stage(db,'REQ','rename','different.md',amended)
    await assert.rejects(publish(db,'REQ',unit),/保留原文件字节/)
    assert.ok(locate(db,req))
  } finally {db.close()}
})

test('035 客服公告先发布者胜出，旧构建不能覆盖',async()=>{
  const db=openVectors(':memory:')
  try {
    buildChunks(db,team,'line')
    stage(db,'NOTICE','add','notice.md',Buffer.from('CS-7 周五前答复。'))
    await assert.rejects(publish(db,'NOTICE',async()=>{
      await publish(db,'NOTICE',unit)
      return unit()
    }),/任务已失效/)
    assert.equal(readableChunks(db,team,'line').length,1)
    assert.throws(()=>stage(db,'NOTICE','correct','../bad.md',bytes),/文件名/)
  } finally {db.close()}
})

test('035 复核真实原答，格式示例和已撤回的材料分开',async()=>{
  const { verify } = await import('../src/handoff.ts')
  const passage={id:'M1',project:'PAY',text:amended.toString().split('\n').find(s=>s.startsWith('PAY-103'))!}
  for (const name of ['baseline','observed']) {
    const {reports} = JSON.parse(readFileSync('lessons/035/'+name+'.json','utf8'))
    assert.equal(reports.length,3)
    const [first,...rest]=reports
    assert.ok(first.messages.at(-1).content.endsWith(passage.text))
    assert.deepEqual(verify(passage,first.raw),name==='baseline'?['due','source']:[])
    assert.match(first.markdown,/12月26日前 \[M1\]/)
    for (const r of rest) {
      assert.doesNotMatch(JSON.stringify(r.messages)+r.markdown,/验证组|26日|\[M1\]/)
      assert.deepEqual(verify(undefined,r.raw),[])
      assert.match(r.markdown,/交样责任：未核实 · 期限：未核实/)
    }
  }
})
