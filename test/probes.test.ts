import test from 'node:test'
import assert from 'node:assert/strict'
import { pack,plan,trace,verify,summarize,seeds } from '../lessons/086/score.ts'
import { build,selectModel } from '../scripts/local.ts'
import { fingerprint } from '../src/vector.ts'
import { expected } from '../lessons/033/sample.ts'
import { type Chunk } from '../src/chunks.ts'
import { readFileSync } from 'node:fs'

const {docs}=JSON.parse(readFileSync(new URL('../lessons/034/observed.json',import.meta.url),'utf8'))
const ranked:Chunk[]=['NEAR:1:1:line:0:29',expected].map(key=>docs.find((d:Chunk)=>d.key===key))
const counter=async(messages:{content:string}[])=>messages.at(-1)!.content.split('\n').length
const example=(input:number,ok=false)=>({
  finish:'stop',usage:{prompt_tokens:input,completion_tokens:30},
  content:JSON.stringify({decision:'回答',facts:[ok?'测试组':'联调组','12月22日前'],refs:['S2']})
})

test('086 故意给相同错答，依次定位召回、装箱、生成，实测计数不同则停止',async()=>{
  const one=ranked.slice(0,1)
  const short=await pack(one,5,counter)
  const tight=await pack(ranked,2,counter)
  const full=await pack(ranked,5,counter)
  assert.deepEqual(short,tight)
  assert.equal(trace(one,short,example(2)).first,'retrieval')
  assert.equal(trace(ranked,tight,example(2)).first,'context')
  const missed=trace(ranked,full,example(3))
  assert.equal(missed.first,'generation')
  assert.equal(missed.grade,'事实错误')
  assert.equal(trace(ranked,full,example(3,true)).first,'pass')
  assert.throws(()=>trace(ranked,full,example(2)),/计数/)
  await assert.rejects(pack(ranked,0,counter),/超限/)
  assert.doesNotMatch(JSON.stringify(missed),/联调组|测试组|12月22日|messages/)
})

test('086 三组成对种子，检测同时修改两个因素、缺跑及替换输入',async()=>{
  const rows:Parameters<typeof summarize>[0]=[]
  for(const seed of seeds) for(const profile of plan(2)) {
    const hits=ranked.slice(0,profile.k)
    const packed=await pack(hits,profile.budget,counter)
    rows.push({...profile,seed,ms:1,...trace(hits,packed,example(packed.input,true))})
  }
  assert.deepEqual(summarize(rows).map(s=>s.passed),[3,0,0,3])
  assert.throws(()=>summarize(rows.slice(1)))
  assert.throws(()=>summarize(rows.map((r,i)=>i===1?{...r,temperature:1}:r)))
  assert.throws(()=>summarize(rows.map((r,i)=>i===3?{...r,inputHash:'bad'}:r)))

  const record={build,weight:selectModel().sha256,window:2048,cache_prompt:false,fingerprint,
    templateHash:'4e9918361c284a93880606d182d64da6a9fe97cdc1f5c5a78c1c8840444246fc',
    queryHash:'a'.repeat(64),indexHash:'b'.repeat(64),rows}
  assert.equal(verify(record).length,4)
  for(const key of ['weight','window','templateHash','fingerprint','queryHash','indexHash','cache_prompt']) {
    assert.throws(()=>verify({...record,[key]:key==='cache_prompt'?true:'unexpected'}))
  }
})
