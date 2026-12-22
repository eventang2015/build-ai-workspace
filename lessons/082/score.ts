import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cases,fingerprint,judge,score,type Run } from '../018/score.ts'
import { author } from '../044/sample.ts'
import { scene } from '../045/sample.ts'
import { collect } from '../../src/coverage.ts'
import { openSnapshot } from '../../src/snapshot.ts'
import { actual } from '../../src/budget.ts'
import type { Message } from '../../src/model.ts'
import papers from './papers.json' with {type:'json'}
import rubric from './grading.json' with {type:'json'}

const normal=cases.find(x=>x.id==='PAY-normal')!
const agreement='MIN:1:2:line:61:90'
type Paper=typeof papers[number]
export const options={maxTokens:32,schema:{type:'object',additionalProperties:false,
  properties:{score:{type:'integer',enum:[0,1,2]}},required:['score']}}
type Call={id:string,messages:Message[],ms:number,result:{content:string,usage:unknown,finish:unknown}}
export type Record82={mode:'cpu',manifest:string,calls:Call[]}

export async function evidence() {
  const db=scene()
  try {
    const {ready}=await collect(db,author)
    const {sources}=openSnapshot(db,author,'C51')
    const frozen=sources.find(r=>r.id==='MIN'&&r.version===1)
    const lines=ready.flatMap(r=>r.chunks).filter(c=>c.id==='MIN')
    const verified=lines.find(c=>c.key===agreement)?.text.trim()
    assert.ok(verified&&verified===frozen?.body,'约定没有对上冻结证据')
    const archive:Run=JSON.parse(readFileSync(new URL('../018/observed.json',import.meta.url),'utf8'))
    score(archive)
    const original=archive.results.find(r=>r.id===normal.id&&r.version==='facts-v1'&&r.repeat===1)!
    const facts=judge(normal,original.raw).delivery
    assert.ok(facts)
    const base=papers.find(p=>p.id==='L7')!
    assert.deepEqual({done:base.done,blocked:base.blocked},{done:facts.done,blocked:facts.blocked})
    assert.equal(verified,'PAY-103。'+base.handoff)
    const refs=Object.fromEntries(lines.map(c=>[c.key,c.text.trim()]))
    return {verified,refs,original:original.raw}
  } finally {db.close()}
}

export function checks(p:Paper,refs:Record<string,string>) {
  // 工单源未提供交接分工。第二份材料中的分工另评。
  const facts=judge(normal,JSON.stringify({done:p.done,blocked:p.blocked,owner:'未知'}))
  const citation=p.ref===agreement&&Object.hasOwn(refs,p.ref)
  return {facts:facts.delivered,errors:facts.errors,citation}
}

export function schedule(verified:string) {
  return papers.map(p=>{
    const messages:Message[]=[
      {role:'system',content:'只评交接句和约定是否同义。用JSON返回score。责任组、交样动作、脱敏回调样本、期限都一致给2分；缺项但无矛盾给1分；任一项矛盾给0分。忽略措辞差异。'},
      {role:'user',content:JSON.stringify({约定:verified,交接句:p.handoff})}
    ]
    return {id:p.id,messages}
  })
}

export function manifest(verified:string) {
  return fingerprint({version:'handoff-1',papers,rubric,source:normal,jobs:schedule(verified),options,temperature:0})
}

export function assess(record:Record82,source:Awaited<ReturnType<typeof evidence>>) {
  const jobs=schedule(source.verified)
  assert.equal(record.mode,'cpu')
  assert.equal(record.manifest,manifest(source.verified),'练习、评语或提示变了')
  assert.equal(record.calls.length,jobs.length,'清单不完整')
  assert.deepEqual(rubric.items.map(r=>r.id),papers.map(p=>p.id))
  assert.equal(new Set(papers.map(p=>p.id)).size,papers.length)
  return record.calls.map(({id,messages,result,ms},i)=>{
    assert.deepEqual({id,messages},jobs[i],'编号、顺序或消息不一致')
    assert.ok(Number.isFinite(ms)&&ms>=0)
    const {input,output,truncated}=actual(result.usage,result.finish)
    assert.ok(input&&output&&truncated===false,'模型返回不完整')
    const value=JSON.parse(result.content)
    assert.ok(value&&Object.keys(value).join()==='score'&&[0,1,2].includes(value.score))
    const {scores,final,why,paperHash}=rubric.items[i]
    assert.equal(paperHash,fingerprint(papers[i]),'原评语不适用于改过的答卷')
    assert.ok(scores.length===2&&[...scores,final].every(s=>[0,1,2].includes(s))&&why.trim())
    const hard=checks(papers[i],source.refs)
    const disputed=new Set([...scores,value.score]).size>1
    const eligible=hard.facts&&hard.citation
    return {id,...hard,model:value.score,scores,disputed,final,why,
      decision:!eligible?'硬规则拒绝':final===2?'复核通过':'语义拒绝'}
  })
}

if(import.meta.main) {
  const record=JSON.parse(readFileSync(process.argv[2]??new URL('observed.json',import.meta.url),'utf8'))
  const rows=assess(record,await evidence())
  console.table(rows.map(({id,facts,citation,model,scores,disputed,final,decision})=>
    ({id,facts,citation,model,scores:scores.join('/'),disputed,final,decision})))
  for(const row of rows) if(row.disputed) console.log(row.id,row.why)
  assert.deepEqual(rows.filter(r=>r.decision==='复核通过').map(r=>r.id),['P8','L7'])
  console.log('GRADES PASS',rows.length,rows.filter(r=>r.disputed).length,'2')
}
