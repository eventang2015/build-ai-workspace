import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const doc=JSON.parse(readFileSync(process.argv[2] ?? new URL('observed.json',import.meta.url),'utf8'))
import {mkdirSync,mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {isDeepStrictEqual} from 'node:util'
import {readTickets,count} from '../../src/report.ts'
import {transaction} from '../../src/snapshot.ts'
import {distribution,report} from './metrics.ts'

const {attempts,receipts,levels}=doc.proof??doc
const tickets=readTickets(new URL('../000/pay.json',import.meta.url))
function answer(kind){
  const facts=count(tickets)
  if(kind==='short')return {done:facts.done}
  assert.equal(kind,'long')
  return facts
}
const at=()=>performance.now()
const round=value=>Number(value.toFixed(3))
mkdirSync('.local',{recursive:true})
const folder=mkdtempSync('.local/direct-')
const db=new DatabaseSync(join(folder,'receipts.sqlite'))
const result=[]
try{
  db.exec(`CREATE TABLE jobs(id TEXT PRIMARY KEY,kind TEXT) STRICT;
    CREATE TABLE attempts(job TEXT PRIMARY KEY REFERENCES jobs(id),data TEXT NOT NULL) STRICT;
    CREATE TABLE receipts(job TEXT PRIMARY KEY REFERENCES jobs(id),id TEXT UNIQUE,body TEXT NOT NULL) STRICT;`)
  const submit=db.prepare('INSERT INTO jobs VALUES(?,?)')
  const lookup=db.prepare('SELECT kind FROM jobs WHERE id=?')
  const record=db.prepare('INSERT INTO attempts VALUES(?,?)')
  const save=db.prepare('INSERT INTO receipts VALUES(?,?,?)')
  const read=db.prepare('SELECT body FROM receipts WHERE job=?')
  for(const size of [1,2,4]){
    const jobs=Array.from({length:4},(_,i)=>({key:size+'-'+i,kind:i%2?'long':'short'}))
    const match=id=>id.startsWith(size+'-')
    const runs=attempts.filter(r=>match(r.key))
    const delivered=receipts.filter(r=>match(r.job))
    assert.deepEqual(runs.map(r=>[r.key,r.group]),jobs.map(j=>[j.key,j.kind]))
    assert.deepEqual(delivered.map(r=>r.job),jobs.map(j=>j.key))
    const level=levels.find(l=>l.size===size)
    const stats=report(runs,delivered.map(r=>r.job),level.stats.wall)
    assert.deepEqual(stats,level.stats)
    const waits=[]
    const start=at()
    for(let i=0;i<4;i+=size){
      const batch=jobs.slice(i,i+size)
      const registered=at()
      transaction(db,()=>{for(const j of batch)submit.run(j.key,j.kind)})
      for(const {key} of batch){
        const queued=at()-registered
        waits.push(queued)
        const body=JSON.stringify(answer(lookup.get(key).kind))
        transaction(db,()=>{
          record.run(key,JSON.stringify({queued,body}))
          save.run(key,randomUUID(),body)
        })
      }
    }
    const wall=at()-start
    let raw=0
    for(const [i,{key,kind}] of jobs.entries()){
      const expected=kind==='short'?{done:2}:{done:2,blocked:['PAY-103']}
      assert.deepEqual(JSON.parse(read.get(key).body),expected)
      assert.deepEqual(JSON.parse(delivered[i].body),expected)
      const ok=isDeepStrictEqual(JSON.parse(runs[i].content),expected)
      assert.equal(ok,runs[i].accepted)
      raw+=Number(ok)
    }
    const keys=jobs.map(j=>j.key).join()
    result.push({size,keys,path:'Qwen + 核对',raw,delivered:stats.successes,
      queue95:stats.all.queue.p95,wall:stats.wall,tokens:stats.input+stats.output},
      {size,keys,path:'直接统计',raw:4,delivered:4,queue95:round(distribution(waits).p95),wall:round(wall),tokens:0})
  }
  assert.equal(db.prepare('SELECT count(*) AS n FROM receipts').get().n,12)
}finally{db.close()}
console.table(result)
console.log('DIRECT PASS 12 12',folder)
