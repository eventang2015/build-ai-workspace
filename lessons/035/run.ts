import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { openEncoder } from '../../encoder/runtime.mjs'
import { openVectors, embedScope } from '../../src/vector.ts'
import { readablePages, team } from '../../src/library.ts'
import { locate, search } from '../../src/indexed.ts'
import { stage, publish, revoke, type Encode } from '../../src/revisions.ts'
import { prepareRankCorpus, expected } from '../033/sample.ts'

const [command,arg] = process.argv.slice(2)
const path = '.local/pay-index.sqlite'
const saved = '.local/old-hits.json'
const requirement = 'REQ:1:1:line:59:91'
const refund = '退款记录必须附什么？'
if (!['init','interrupt','resume','add','find','revoke','status'].includes(command)) {
  throw Error('请选择 init、interrupt、resume、add、find、revoke 或 status')
}
if (existsSync(path)===(command==='init')) throw Error('请在新目录初始化一次，后续操作沿用该库')
mkdirSync('.local',{recursive:true})
const db = openVectors(path)

function status() {
  console.table(readablePages(db,team).map(({id,version,file,page})=>({id,version,file,page})))
  console.table(db.prepare('SELECT id,base,kind,file FROM staged ORDER BY id').all())
}
function checkOld() {
  const keys:string[] = JSON.parse(readFileSync(saved,'utf8'))
  const rows = keys.map(key=>({key,stored:!!db.prepare('SELECT 1 FROM embeddings WHERE key=?').get(key),
    readable:!!locate(db,key)}))
  console.table(rows)
  return rows
}
async function run(encode:Encode) {
  if (command==='init') {
    await prepareRankCorpus(db)
    console.log('初始向量数',await embedScope(db,team,encode))
    const first = await search(db,encode)
    const second = await search(db,encode,refund)
    console.log('旧榜',first,second)
    assert.ok(first.keys.includes(expected) && second.keys.includes(requirement))
    writeFileSync(saved,JSON.stringify([expected,requirement]))
  } else if (command==='interrupt') {
    stage(db,'REQ','rename','return-rules.md',readFileSync('lessons/028/samples/requirements.md'))
    stage(db,'MIN','correct','amended.md',readFileSync('lessons/035/amended.md'))
    let done = 0
    await assert.rejects(publish(db,'MIN',async text=>{
      if (done===1) throw Error('演练中断')
      const result = await encode(text)
      done++
      return result
    }),/演练中断/)
    assert.equal(done,1)
    assert.equal(db.prepare('SELECT 1 FROM versions WHERE version=2').get(),undefined)
    assert.deepEqual(checkOld().map(r=>r.readable),[false,true])
    console.log('演练中断，已编码 1 行，未发布')
  } else if (command==='resume') {
    const jobs = db.prepare('SELECT id FROM staged ORDER BY id').all()
    for (const {id} of jobs) console.log('已切换',await publish(db,String(id),encode))
    if (!jobs.length) console.log('没有待发布任务')
    if (locate(db,'REQ:2:1:line:59:91')) {
      assert.ok(checkOld().every(r=>r.stored && !r.readable))
      assert.ok((await search(db,encode,refund)).keys.includes('REQ:2:1:line:59:91'))
    }
  } else if (command==='add') {
    if (!arg) throw Error('请提供测试文档路径')
    stage(db,'NEW','add',basename(arg),readFileSync(arg))
    console.log('已加入',await publish(db,'NEW',encode))
  } else {
    const hits = await search(db,encode,arg)
    console.table(hits.distances)
    for (const key of hits.keys) {
      const row = locate(db,key)
      if (row) console.log(key,row.label,row.text)
    }
  }
}

try {
  if (command==='revoke') revoke(db,'MIN')
  else if (command!=='status') {
    const engine = await openEncoder()
    try { await run(engine.encode) } finally { await engine.close() }
  }
  status()
} finally { db.close() }
