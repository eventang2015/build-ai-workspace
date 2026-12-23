import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { transaction } from '../../src/snapshot.ts'
import { stream,task } from './stream.mjs'
import assert from 'node:assert/strict'

if(!process.send) throw Error('请从 qa/capacity.mjs 启动')
const [file,mode]=process.argv.slice(2)
const db=new DatabaseSync(file)
const elapsed=t=>Math.round(performance.now()-t)
try {
  db.exec(`CREATE TABLE IF NOT EXISTS jobs(
    id TEXT PRIMARY KEY,kind TEXT,created REAL,attempts INTEGER NOT NULL DEFAULT 0
  ) STRICT;
  CREATE TABLE IF NOT EXISTS attempts(
    job TEXT REFERENCES jobs(id),n INTEGER,data TEXT NOT NULL,PRIMARY KEY(job,n)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS receipts(
    job TEXT PRIMARY KEY REFERENCES jobs(id),id TEXT UNIQUE NOT NULL,body TEXT NOT NULL
  ) STRICT;`)
  const receipt=id=>db.prepare('SELECT id,body FROM receipts WHERE job=?').get(id)
  async function execute(key,queued,fault) {
    const job=db.prepare('SELECT kind,attempts FROM jobs WHERE id=?').get(key)
    const group=job.kind
    if(receipt(key)) {
      assert.deepEqual(JSON.parse(receipt(key).body),task(group).expected)
      return receipt(key).id
    }
    if(job.attempts>=2) throw Error('尝试次数已用完')
    const start=performance.now()
    const result=await stream(group,fault==='timeout')
    const state=fault??'sent'
    const {first,complete,expected,accepted,prefill,decode,cache,timeoutAt}=result
    const {usage,content}=result.result
    const row={key,group,state,queued,first,complete,accepted,content,prefill,decode,cache,timeoutAt,
      input:usage.prompt_tokens,output:usage.completion_tokens,elapsed:elapsed(start)}
    transaction(db,()=>{
      db.prepare('UPDATE jobs SET attempts=attempts+1 WHERE id=?').run(key)
      db.prepare('INSERT INTO attempts VALUES(?,?,?)').run(key,job.attempts+1,JSON.stringify(row))
      // 交付只用程序核对后的事实。计量端看到的迟到结果不跨到业务端。
      if(state!=='timeout') db.prepare('INSERT INTO receipts VALUES(?,?,?)')
        .run(key,randomUUID(),JSON.stringify(expected))
    })
    if(state==='interrupted') process.exit(89)
    return receipt(key)?.id
  }
  const submit=(id,kind,at)=>db.prepare('INSERT INTO jobs(id,kind,created) VALUES(?,?,?)').run(id,kind,at)
  if(mode==='normal') {
    for(const size of [1,2,4]) {
      const start=performance.now()
      for(let i=0;i<4;i+=size) {
        const batch=Array.from({length:size},(_,j)=>size+'-'+(i+j))
        const at=performance.now()
        transaction(db,()=>batch.forEach((id,j)=>submit(id,(i+j)%2?'long':'short',at)))
        for(const id of batch) assert.ok(await execute(id,elapsed(at)))
      }
      process.send({size,wall:elapsed(start)})
    }
  } else if(mode==='fault') {
    const at=performance.now()
    submit('timeout','short',at)
    assert.equal(await execute('timeout',elapsed(at),'timeout'),undefined)
    assert.equal(receipt('timeout'),undefined)
    assert.ok(await execute('timeout',0))
    const last=performance.now()
    submit('exit','long',last)
    await execute('exit',elapsed(last),'interrupted')
  } else if(mode==='restart') {
    const before=receipt('exit')
    assert.ok(before)
    assert.equal(await execute('exit',0),before.id)
    process.send({reused:before.id})
  } else throw Error('未知演练')
} finally {
  db.close()
  if(process.connected) process.disconnect()
}
