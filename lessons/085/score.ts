import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fingerprint } from '../018/score.ts'
import { actual } from '../../src/budget.ts'
import { build,selectModel } from '../../scripts/local.ts'
import type { Message } from '../../src/model.ts'
import cases from './dev.json' with {type:'json'}

const fields=['reason','owner'] as const
type Field=typeof fields[number]
type Prompt={id:string,instruction:string,example:{material:string,answer:Record<Field,string>}}
type Case=typeof cases[number]
export const versions=['original','guarded','boundary'] as const
export type Version=typeof versions[number]
const schema={type:'object',additionalProperties:false,required:fields,
  properties:{reason:{type:'string',enum:['未核实','规则变化','样本延期','环境故障']},
    owner:{type:'string',enum:['未核实','顾岚','沈舟','林晓']}}}
export const options={maxTokens:64,schema}
export const sampling={temperature:0,seed:85,cache_prompt:false}

export function load(id:Version) {
  if(!versions.includes(id)) throw Error('没有登记这个提示版本')
  const prompt:Prompt=JSON.parse(readFileSync(new URL(id+'.json',import.meta.url),'utf8'))
  assert.equal(prompt.id,id)
  return prompt
}

export function jobs() {
  const [base,rule,pair]=versions.map(load)
  assert.equal(base.instruction,pair.instruction)
  assert.deepEqual(base.example,rule.example)
  assert.notEqual(base.instruction,rule.instruction)
  assert.notDeepEqual(base.example,pair.example)
  const plan=[]
  for(const [index,row] of cases.entries()) {
    // 每题旋转首个版本，三版各有两次排在最前。
    for(let j=0;j<versions.length;j++) {
      const version=versions[(index+j)%versions.length]
      plan.push(job(row,version,false))
    }
  }
  for(const row of cases) plan.push(job(row,'original',true))
  return plan
}

function job(row:Case,version:Version,rollback:boolean) {
  const config=load(version)
  const messages:Message[]=[
    {role:'system',content:config.instruction},
    {role:'user',content:config.example.material},
    {role:'assistant',content:JSON.stringify(config.example.answer)},
    {role:'user',content:row.material}
  ]
  return {id:row.id,version,rollback,messages}
}

export function manifest() {
  return fingerprint({suite:'delays-1',cases,configs:versions.map(load),options,sampling,
    build,weight:selectModel().sha256,window:2048})
}

export function grade(row:Case,content:string) {
  let answer
  try {answer=JSON.parse(content)} catch {return ['格式错误']}
  if(!answer||Object.keys(answer).sort().join()!=='owner,reason'||
    !fields.every(k=>schema.properties[k].enum.includes(answer[k]))) return ['格式错误']
  return fields.filter(k=>answer[k]!==row[k]).map(k=>
    (k==='owner'?'负责人':'原因')+(row[k]==='未核实'?'无依据':'不符'))
}

type Call=ReturnType<typeof job>&{result:{content:string,usage:unknown,finish:unknown},ms:number}
type Run={mode:'cpu',build:string,weight:string,templateHash:string,window:number,manifest:string,calls:Call[]}

export function score(record:Run) {
  assert.equal(record.mode,'cpu')
  assert.equal(record.build,build)
  assert.equal(record.window,2048)
  assert.equal(record.weight,selectModel().sha256)
  assert.equal(record.templateHash,'4e9918361c284a93880606d182d64da6a9fe97cdc1f5c5a78c1c8840444246fc')
  assert.equal(record.manifest,manifest(),'请用原版配置复算')
  const expected=jobs()
  assert.equal(record.calls.length,expected.length)
  const rows=record.calls.map(({result,ms,...identity},i)=>{
    assert.deepEqual(identity,expected[i])
    assert.ok(Number.isFinite(ms)&&ms>=0)
    const {input,output,truncated}=actual(result.usage,result.finish)
    assert.ok(input&&output&&truncated===false)
    const details=result.usage as {prompt_tokens_details?:{cached_tokens?:number}}
    assert.equal(details.prompt_tokens_details?.cached_tokens,0,'实验要求不复用提示缓存')
    const {id,version,rollback}=identity
    const errors=grade(cases.find(c=>c.id===id)!,result.content)
    return {id,version,rollback,errors,ms,input,output}
  })
  const changes=cases.map(({id})=>{
    const find=(version:Version,rollback=false)=>rows.find(r=>r.id===id&&r.version===version&&r.rollback===rollback)!
    const before=find('original').errors
    const after=find('original',true).errors
    const diff=(v:Version)=>{
      const next=find(v).errors
      return {fixed:before.filter(e=>!next.includes(e)),left:before.filter(e=>next.includes(e)),
        introduced:next.filter(e=>!before.includes(e))}
    }
    return {id,before,guarded:diff('guarded'),boundary:diff('boundary'),after,
      same:JSON.stringify(before)===JSON.stringify(after)}
  })
  return {rows,changes}
}

if(import.meta.main) {
  const record=JSON.parse(readFileSync(process.argv[2]??new URL('observed.json',import.meta.url),'utf8'))
  const {changes}=score(record)
  for(const row of changes) console.log(row.id,JSON.stringify(row))
  console.log('PROMPTS PASS',changes.length,changes.filter(r=>r.same).length)
}
