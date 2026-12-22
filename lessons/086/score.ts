import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { build,selectModel } from '../../scripts/local.ts'
import { fingerprint } from '../../src/vector.ts'
import type { Chunk } from '../../src/chunks.ts'
import { actual,type Counter } from '../../src/budget.ts'
import { fingerprint as hash } from '../018/score.ts'
import { current, expected } from '../033/sample.ts'
import { judge,prompt,questions,schema } from '../034/score.ts'

const question=questions[0]
export const options={schema,maxTokens:128}
export const seeds=[17,29,43]
export function plan(narrow:number) {
  if(!Number.isSafeInteger(narrow)||narrow<1||narrow>=512) throw Error('紧预算不成立')
  const base={k:2,budget:512,temperature:0}
  return [
    {group:'base',...base},
    {group:'search',...base,k:1},
    {group:'context',...base,budget:narrow},
    {group:'sampling',...base,temperature:1}
  ]
}

export async function pack(ranked:Chunk[],budget:number,measure:Counter) {
  const shown:Chunk[]=[]
  const render=(docs:Chunk[])=>prompt(question.question,docs)
  let messages=render(shown)
  let input=await measure(messages)
  if(input>budget) throw Error('问题与规则已超限')
  for(const doc of ranked.filter(current)) {
    const next=render([...shown,doc])
    const size=await measure(next)
    if(size>budget) break
    shown.push(doc)
    messages=next
    input=size
  }
  return {shown,messages,input}
}

type Result={content:string,usage:unknown,finish:unknown}
export function trace(ranked:Chunk[],packed:Awaited<ReturnType<typeof pack>>,result:Result) {
  const {messages,shown,input}=packed
  assert.deepEqual(messages,prompt(question.question,shown))
  assert.deepEqual(shown,ranked.filter(current).slice(0,shown.length))
  const usage=actual(result.usage,result.finish)
  assert.equal(input,usage.input,'服务输入与装箱计数不符')
  const grade=judge(question,shown,result.content,result.finish)
  const refs=(docs:Chunk[])=>docs.map(d=>({key:d.key,hash:hash(d.text)}))
  const hit=(docs:Chunk[])=>docs.some(d=>d.key===expected)
  const first=!hit(ranked)?'retrieval':!hit(shown)?'context':grade==='通过'?'pass':'generation'
  return {candidates:refs(ranked),shown:refs(shown),inputHash:hash(messages),answerHash:hash(result.content),
    ...usage,grade,first}
}

export function summarize(rows:Row[]) {
  assert.equal(rows.length,4*seeds.length)
  const tight=rows.find(r=>r.group==='context')!.budget
  const profiles=plan(tight)
  const groups=profiles.map(config=>{
    const runs=rows.filter(r=>r.group===config.group)
    assert.deepEqual(runs.map(r=>r.seed),seeds)
    for(const r of runs) {
      const {group,k,budget,temperature}=r
      assert.deepEqual({group,k,budget,temperature},config)
      assert.ok(r.input&&r.input<=budget&&r.ms>0)
      assert.equal(r.candidates.length,k)
      assert.deepEqual(r.candidates,rows[0].candidates.slice(0,k))
      assert.deepEqual(r.shown,r.candidates.slice(0,group==='search'||group==='context'?1:2))
      assert.equal(r.inputHash,group==='base'||group==='sampling'?rows[0].inputHash:rows[1].inputHash)
      assert.equal(r.first,group==='search'?'retrieval':group==='context'?'context':
        r.grade==='通过'?'pass':'generation')
    }
    return {group:config.group,passed:runs.filter(r=>r.first==='pass').length,n:runs.length,
      distinct:new Set(runs.map(r=>r.answerHash)).size,ms:runs.reduce((n,r)=>n+r.ms,0)}
  })
  assert.notEqual(rows[0].inputHash,rows[1].inputHash)
  assert.equal(rows[0].candidates[1].key,expected)
  return groups
}
type Row=ReturnType<typeof trace>&ReturnType<typeof plan>[number]&{seed:number,ms:number}

export function verify(proof:{
  build:string,weight:string,window:number,templateHash:string,cache_prompt:boolean,
  fingerprint:string,indexHash:string,queryHash:string,rows:Row[]
}) {
  assert.equal(proof.build,build)
  assert.equal(proof.weight,selectModel().sha256)
  assert.equal(proof.window,2048)
  assert.equal(proof.templateHash,'4e9918361c284a93880606d182d64da6a9fe97cdc1f5c5a78c1c8840444246fc')
  assert.equal(proof.cache_prompt,false)
  assert.equal(proof.fingerprint,fingerprint)
  for(const digest of [proof.indexHash,proof.queryHash]) assert.match(digest,/^[a-f0-9]{64}$/)
  return summarize(proof.rows)
}

if(import.meta.main) {
  const data=JSON.parse(readFileSync(process.argv[2]??new URL('observed.json',import.meta.url),'utf8'))
  const proof=data.proof??data
  if(data.calls) {
    assert.equal(data.calls.length,proof.rows.length)
    for(const [i,c] of data.calls.entries()) {
      const {profile,seed,ms,ranked,result}=c
      assert.equal(result.usage.prompt_tokens_details?.cached_tokens,0)
      const row={...profile,seed,ms,setupMs:c.setupMs,...trace(ranked,c,result)}
      assert.deepEqual(row,proof.rows[i])
    }
  }
  console.table(verify(proof))
}
