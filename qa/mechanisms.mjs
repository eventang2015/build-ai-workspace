import { shift } from '../lessons/077/clock.mjs'
import { withModel } from '../scripts/session.ts'
import { selectModel,build } from '../scripts/local.ts'
import { properties } from '../src/tokenizer.ts'
import { peakBytes } from '../scripts/peak.ts'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { copyFileSync,existsSync,mkdirSync,mkdtempSync,writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/mechanisms-')
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const args=process.argv.slice(2)
  if(args.length&&!(args.length===1&&args[0]==='--direct')) throw Error('只接受 --direct')
  const {calls,...first}=await shift(dir,'open','direct')
  assert.equal(calls.length,2)
  const paths=[]
  for(const method of args.length?['direct']:['direct','queue']) {
    const work=join(dir,method)
    mkdirSync(work)
    // 初始应用已关闭。两条路径从同一份待审稿分叉，独立运行。
    assert.ok(!existsSync(join(dir,'north.sqlite-wal')))
    for(const file of ['north.sqlite','open.json']) copyFileSync(join(dir,file),join(work,file))
    const lost=await shift(work,'lost',method)
    const next=await shift(work,'recover',method)
    const attempts=lost.attempts+next.attempts
    assert.equal(attempts,method==='queue'?3:2)
    assert.equal(lost.calls.length+next.calls.length,0)
    paths.push({method,attempts,lost,next})
  }
  const proof={first,paths}
  const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
  writeFileSync(args.length?'.local/direct.json':'.local/mechanisms.json',
    JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,proof},null,2))
  console.log('MECHANISMS PASS',paths.map(p=>p.attempts).join(','),
    paths.map(p=>p.next.proof.final.receipts.length).join(','),calls.length)
})
