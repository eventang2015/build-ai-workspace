import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fingerprint } from '../018/score.ts'
import { build,selectModel } from '../../scripts/local.ts'
import { actual } from '../../src/budget.ts'
import type { Message } from '../../src/model.ts'

type Sample={id:string,text:string,high:boolean,missing:boolean,audit?:string}
export const dev:Sample[]=readFileSync(new URL('dev.jsonl',import.meta.url),'utf8').trim().split(/\r?\n/).map(line=>JSON.parse(line))
assert.equal(dev.length,100)
assert.equal(new Set(dev.map(d=>d.text)).size,100)
assert.equal(dev.filter(d=>d.high).length,5)
for(const [i,d] of dev.entries()) {
  assert.equal(d.id,'DEV-'+String(i+1).padStart(3,'0'))
  assert.ok(d.text.trim()&&typeof d.high==='boolean')
  assert.equal(!!d.audit,d.missing)
}

const byId=new Map(dev.map(d=>[d.id,d]))
const rule='把交接记录二分类。约定今天或更早交付、现在仍未交，判高。已交、未到期或证据不足判普。仅依据当前记录。输出JSON。'
export const options={maxTokens:32,schema:{type:'object',additionalProperties:false,
  properties:{risk:{type:'string',enum:['高','普']}},required:['risk']}}
export const messages=(d:Sample):Message[]=>[{role:'system',content:rule},{role:'user',content:d.text}]
export const sampling={temperature:0,seed:87,cache_prompt:false}
export const manifest=fingerprint({dev,rule,options,sampling,build,model:selectModel().sha256,window:2048})
export const keyword=(d:Sample)=>/阻塞|延期|到期/.test(d.text)
export function confusion(set:Sample[],predict:(d:Sample)=>boolean) {
  const missed:string[]=[],falseAlarms:string[]=[]
  let tp=0,tn=0
  for(const d of set) {
    const high=predict(d)
    if(d.high) {
      if(high) tp++
      else missed.push(d.id)
    } else if(high) falseAlarms.push(d.id)
    else tn++
  }
  const fp=falseAlarms.length,fn=missed.length
  const div=(a:number,b:number)=>b?a/b:null
  return {n:set.length,tp,tn,fp,fn,accuracy:div(tp+tn,set.length),
    precision:div(tp,tp+fp),recall:div(tp,tp+fn),f1:div(2*tp,2*tp+fp+fn),
    cost:8*fn+fp,missed,falseAlarms}
}

type Call={id:string,ms:number,inputHash:string,result:{content:string,finish:unknown,usage:unknown}}
type Report={window:number,manifest:string,templateHash:string,weight:string,build:string,calls:Call[]}
export function collect(data:Report) {
  assert.equal(data.window,2048)
  assert.equal(data.manifest,manifest,'样本或推理配置变化')
  assert.equal(data.weight,selectModel().sha256)
  assert.equal(data.build,build)
  assert.equal(data.templateHash,'4e9918361c284a93880606d182d64da6a9fe97cdc1f5c5a78c1c8840444246fc')
  const result=new Map<string,boolean>()
  for(const call of data.calls) {
    const d=byId.get(call.id)
    assert.ok(d&&!result.has(call.id),'事件未知或重复')
    assert.equal(call.inputHash,fingerprint(messages(d)))
    const usage=actual(call.result.usage,call.result.finish)
    assert.ok(usage.input&&usage.output&&usage.truncated===false&&call.ms>0)
    const details=call.result.usage as {prompt_tokens_details?:{cached_tokens?:number}}
    assert.equal(details.prompt_tokens_details?.cached_tokens,0,'基线关闭提示缓存')
    const reply=JSON.parse(call.result.content)
    assert.deepEqual(Object.keys(reply),['risk'])
    assert.ok(['高','普'].includes(reply.risk))
    result.set(call.id,reply.risk==='高')
  }
  return result
}

export function score(data:Report) {
  const answers=collect(data)
  assert.equal(answers.size,dev.length,'只跑了一部分，不能报告完整模型指标')
  const model=(d:Sample)=>answers.get(d.id)!
  const compare=(set:Sample[])=>({ordinary:confusion(set,()=>false),
    keyword:confusion(set,keyword),model:confusion(set,model)})
  return {all:compare(dev),sufficient:compare(dev.filter(d=>!d.missing)),
    needEvidence:dev.filter(d=>d.missing).map(d=>d.id)}
}

if(import.meta.main) {
  const data=JSON.parse(readFileSync(process.argv[2]??new URL('observed.json',import.meta.url),'utf8'))
  const report=score(data)
  for(const group of ['all','sufficient'] as const) {
    console.log(group)
    for(const [name,r] of Object.entries(report[group])) console.log(name,JSON.stringify(r))
  }
  console.log('需补材料',report.needEvidence)
}
