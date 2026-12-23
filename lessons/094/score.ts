import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { fingerprint } from '../018/score.ts'
import { dev } from '../087/score.ts'
import { actual } from '../../src/budget.ts'
import { build } from '../../scripts/local.ts'
import type { Message } from '../../src/model.ts'
import gate from '../093/gate.json' with {type:'json'}

export const locked='43d04cfddde476123c0ba33ccf028ed9e59bb79c9132a7690ae531e3460a8489'
assert.equal(createHash('sha256').update(readFileSync(new URL('../093/gate.json',import.meta.url))).digest('hex'),locked)
type Sample={event:string,text:string,high:boolean,missing:boolean,old:boolean}
type Answer='高'|'普'|'缺'|'无效'
type Prediction=Sample & {answer:Answer,ms:number}
export const sampling={temperature:gate.qwen.temperature,seed:94,cache_prompt:false}
export const options={maxTokens:gate.qwen.maxTokens,schema:{type:'object',additionalProperties:false,
  properties:{risk:{type:'string',enum:gate.qwen.format.risk}},required:['risk']}}

export function events() {
  const file=readFileSync(new URL('../090/holdout.jsonl',import.meta.url),'utf8')
  const rows=file.trim().split(/\r?\n/).map(line=>JSON.parse(line))
  const sorted=rows.map(row=>Object.fromEntries(Object.entries(row).sort(([a],[b])=>a<b?-1:a>b?1:0)))
  assert.equal(fingerprint(sorted),gate.events,'留出数据不符')
  assert.equal(rows.length,16)
  assert.equal(new Set(rows.map(d=>d.event)).size,16)
  const cases:Sample[]=rows.map(d=>{
    assert.ok(d.review.length===2&&d.review[0]===d.review[1]&&typeof d.review[0]==='boolean')
    return {event:d.event,text:d.text,high:d.review[0],missing:false,old:false}
  })
  for(const id of gate.qwen.old) {
    const d=dev.find(r=>r.id===id)!
    cases.push({event:id,text:d.text,high:d.high,missing:d.missing,old:true})
  }
  return cases
}

export function jobs(samples=events()) {
  const db=new DatabaseSync(':memory:')
  try {
    db.exec('CREATE TABLE records(event TEXT PRIMARY KEY,body TEXT NOT NULL) STRICT')
    for(const d of samples) if(!d.old)
      db.prepare('INSERT INTO records VALUES(?,?)').run(d.event,d.text)
    db.exec('PRAGMA query_only=ON')
    return samples.flatMap((d,i)=>{
      const hidden=!d.old&&Number(d.event.split('-')[1])%2===0
      const source=hidden?d.text.split('。')[0]+'。':d.text
      if(hidden) assert.ok(source.length>1&&d.text.startsWith(source)&&d.text!==source)
      const order=gate.qwen.methods
      return order.map((_,j)=>{
        const method=order[(i+j)%order.length]
        const lookup=hidden&&method==='lookup'
        const text=lookup?db.prepare('SELECT body FROM records WHERE event=?').get(d.event)?.body:source
        assert.equal(typeof text,'string')
        if(lookup) assert.equal(text,d.text)
        const messages:Message[]=[
          {role:'system',content:method==='short'?gate.qwen.short:gate.qwen.clear},
          {role:'user',content:String(text)}]
        return {method,event:d.event,lookup,messages,input:fingerprint(messages),
          missing:d.missing||(hidden&&!lookup)}
      })
    })
  } finally {db.close()}
}

export function metrics(rows:Prediction[]) {
  const unsupported=rows.filter(r=>r.missing&&(r.answer==='高'||r.answer==='普'))
  const missed=rows.filter(r=>r.high&&r.answer!=='高')
  const falseAlarms=rows.filter(r=>!r.high&&r.answer==='高')
  const ids=(list:Prediction[])=>list.map(r=>r.event)
  return {n:rows.length,miss:ids(missed),falseAlarm:ids(falseAlarms),
    invalid:ids(rows.filter(r=>r.answer==='无效')),unsupported:ids(unsupported),
    abstain:ids(rows.filter(r=>r.answer==='缺')),
    supported:rows.filter(r=>!r.missing&&r.answer===(r.high?'高':'普')).length,
    solved:ids(rows.filter(r=>!r.missing&&r.answer===(r.high?'高':'普'))),
    cost:gate.cost.miss*missed.length+gate.cost.falseAlarm*falseAlarms.length,
    ms:Math.round(rows.reduce((sum,r)=>sum+r.ms,0)*1000)/1000}
}

export function changes(before:string[],after:string[]) {
  const a=new Set(before), b=new Set(after)
  return {gained:after.filter(id=>!a.has(id)),lost:before.filter(id=>!b.has(id))}
}

export function decide(base:ReturnType<typeof metrics>,candidate:ReturnType<typeof metrics>,newErrors:number) {
  assert.equal(base.n,candidate.n)
  const r=gate.rules
  return candidate.miss.length<base.miss.length&&candidate.cost<base.cost&&
    candidate.falseAlarm.length-base.falseAlarm.length<=r.maxAddedFalseAlarms&&
    candidate.invalid.length<=r.maxInvalid&&candidate.unsupported.length<=r.maxUnsupported&&
    newErrors<=r.maxNewOldTaskErrors
}

function answer(content:string,finish:unknown):Answer {
  if(finish!=='stop') return '无效'
  let data
  try {data=JSON.parse(content)} catch {return '无效'}
  if(!data||Object.keys(data).join()!=='risk'||!gate.qwen.format.risk.includes(data.risk)) return '无效'
  return data.risk
}

type Call={event:string,method:string,input:string,lookup:boolean,ms:number,
  result:{content:string,usage:unknown,finish:unknown}}
type Qwen={gate:string,sampling:typeof sampling,build:string,weight:string,window:number,templateHash:string,calls:Call[]}

export function qwen(data:Qwen) {
  assert.equal(data.gate,locked)
  assert.deepEqual(data.sampling,sampling)
  assert.equal(data.build,build)
  assert.equal(data.weight,gate.qwen.model)
  assert.equal(data.window,2048)
  assert.equal(data.templateHash,'4e9918361c284a93880606d182d64da6a9fe97cdc1f5c5a78c1c8840444246fc')
  const cases=events()
  const planned=jobs(cases)
  assert.equal(data.calls.length,planned.length)
  const rows=data.calls.map((c,i)=>{
    const job=planned[i]
    for(const k of ['method','input','lookup','event'] as const) assert.equal(c[k],job[k])
    const usage=actual(c.result.usage,c.result.finish)
    assert.ok(usage.input&&usage.output&&c.ms>0)
    const details=c.result.usage as {prompt_tokens_details?:{cached_tokens?:number}}
    assert.equal(details.prompt_tokens_details?.cached_tokens,0)
    return {...cases.find(d=>d.event===c.event)!,method:c.method,ms:c.ms,missing:job.missing,
      answer:answer(c.result.content,c.result.finish)}
  })
  const reports=gate.qwen.methods.map(method=>{
    const set=rows.filter(r=>r.method===method)
    const old=set.filter(r=>r.old)
    const errors=old.filter(r=>r.answer!==(r.missing?'缺':r.high?'高':'普')).map(r=>r.event)
    return {method,result:metrics(set.filter(r=>!r.old)),oldErrors:errors,oldMs:old.reduce((s,r)=>s+r.ms,0)}
  })
  return reports.map((r,i)=>{
    if(!i) return r
    const previous=reports[i-1]
    const newErrors=r.oldErrors.filter(id=>!previous.oldErrors.includes(id))
    return {...r,newErrors,...changes(previous.result.solved,r.result.solved),pass:decide(previous.result,r.result,newErrors.length)}
  })
}

type Point={event:string,input:string,label:string,scores:number[],top:number,us:number}
type Pair={gate:string,events:string,base:string,selected:string,
  outputs:{method:string,version:string,rows:Point[],old:{correct:boolean[],us:number}}[]}

export function tiny(data:Pair) {
  assert.equal(data.gate,locked)
  assert.equal(data.events,gate.events)
  const cases=events().filter(d=>!d.old)
  const outputs=data.outputs
  assert.deepEqual(outputs.map(r=>r.method),gate.tiny.methods)
  assert.deepEqual(outputs.map(r=>r.version),[data.base,data.selected])
  assert.notEqual(data.base,data.selected)
  const baseline=outputs[0].old.correct
  assert.ok(baseline.length>0)
  const reports=outputs.map(({method,rows,old})=>{
    assert.equal(rows.length,cases.length)
    assert.equal(old.correct.length,baseline.length)
    assert.ok(old.correct.every(v=>typeof v==='boolean')&&old.us>0)
    const rawInvalid=rows.filter(r=>![5,6].includes(r.top)).length
    const inputs=rows.map((r,i)=>{
      const sample=cases[i]
      assert.equal(sample.event,r.event)
      assert.equal(fingerprint(sample.text),r.input)
      assert.ok(r.us>0&&Number.isInteger(r.top)&&r.top>=0&&r.top<198)
      assert.ok(r.scores.length===2&&r.scores.every(Number.isFinite))
      const label:Answer=r.scores[1]>r.scores[0]?'高':'普'
      assert.equal(r.label,label)
      return {...sample,answer:label,ms:r.us/1000}
    })
    return {method,result:metrics(inputs),rawInvalid,oldCorrect:old.correct.filter(Boolean).length,
      oldTotal:baseline.length,oldMs:old.us/1000,newErrors:old.correct.filter((ok,i)=>baseline[i]&&!ok).length}
  })
  return {reports,...changes(reports[0].result.solved,reports[1].result.solved),pass:decide(reports[0].result,reports[1].result,reports[1].newErrors)}
}

if(import.meta.main) {
  const data=process.argv[2]==='--local'?
    {tiny:JSON.parse(readFileSync('.local/paired.json','utf8')).results,
      qwen:JSON.parse(readFileSync('.local/blind.json','utf8'))}:
    JSON.parse(readFileSync(new URL('observed.json',import.meta.url),'utf8'))
  console.log(JSON.stringify({tiny:tiny(data.tiny),qwen:qwen(data.qwen)},null,2))
}
