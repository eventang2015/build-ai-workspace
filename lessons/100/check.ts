import assert from 'node:assert/strict'
import { parse,digest,revise,jobs,prepare,review,type Batch } from './handoff.ts'
import { actual } from '../../src/budget.ts'
import { readFileSync } from 'node:fs'

export type Call=ReturnType<typeof jobs>&{ms:number,result:{content:string,usage:unknown,finish:unknown}}
export type Receipt={id:string,body:ReturnType<typeof prepare>['body']}
export type Evidence={mode:string,input:Batch,calls:Call[],proof:{
  versions:ReturnType<typeof prepare>[],timeout:string,suspended:boolean,stale:number,
  before:number,found:Receipt,retried:Receipt,closed:number,denied:number,total:number
}}

export function candidate(b:Batch,v:number,c:Call) {
  const {messages,options}=jobs(b)
  assert.deepEqual(c.messages,messages)
  assert.deepEqual(c.options,options)
  const usage=actual(c.result.usage,c.result.finish)
  assert.ok(usage.input&&usage.output&&usage.output<=48&&usage.truncated===false)
  assert.ok(Number.isFinite(c.ms)&&c.ms>=0)
  return prepare(b,v,JSON.parse(c.result.content))
}

export function verify(e:Evidence,challenge:Batch) {
  assert.equal(e.mode,'cpu')
  assert.deepEqual(e.input,parse(challenge))
  const original=parse(challenge),next=revise(original)
  const {proof:p,calls}=e
  assert.equal(calls.length,2)
  const versions=[original,next].map((b,i)=>candidate(b,i+1,calls[i]))
  assert.deepEqual(p.versions,versions)
  for(const [i,b] of [original,next].entries()) {
    // 另外一种算法。三张减去同号且签字的张数。
    const expected=b.sheets.length-b.sheets.filter(s=>s.asset===s.form&&s.signed).length
    assert.equal(versions[i].body.count,expected)
    assert.equal(versions[i].body.source,digest(b.sheets))
  }
  assert.equal(Math.abs(review(original).count-review(next).count),1)
  assert.equal(p.stale,409)
  assert.equal(p.before,0)
  assert.equal(p.timeout,'TimeoutError')
  assert.equal(p.suspended,true)
  assert.match(p.found.id,/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/)
  assert.deepEqual(p.found.body,versions[1].body)
  assert.deepEqual(p.retried,p.found)
  assert.deepEqual([p.closed,p.denied,p.total],[403,403,1])
  return versions.map(({body,matched,useful},i)=>({
    version:i+1,raw:JSON.parse(calls[i].result.content).count,matched,useful,
    count:body.count,advice:body.advice,ms:calls[i].ms
  }))
}

if(import.meta.main) {
  const input=JSON.parse(readFileSync(process.argv[2]??new URL('sample.json',import.meta.url),'utf8'))
  const evidence=JSON.parse(readFileSync(process.argv[3]??new URL('observed.json',import.meta.url),'utf8'))
  console.table(verify(evidence,input))
  console.log('CHECK PASS',evidence.input.batch,evidence.proof.found.id,'仅复算示例记录，个人答辩另验')
}
