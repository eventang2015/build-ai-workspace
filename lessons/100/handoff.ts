import { createHash } from 'node:crypto'
import type { Message } from '../../src/model.ts'

export type Sheet={asset:string,form:string,signed:boolean,note:string}
export type Batch={batch:string,sheets:Sheet[],change:string}
const id=/^[A-Z][A-Z0-9]{1,11}$/
const fields=(x:unknown,list:string)=>!!x&&typeof x==='object'&&Object.keys(x).sort().join()===list
export function parse(data:unknown):Batch {
  const b=data as Batch
  if(!fields(b,'batch,change,sheets')||typeof b.batch!=='string'||!id.test(b.batch)||
    !Array.isArray(b.sheets)||b.sheets.length!==3) throw Error('请提供批号和三张单')
  const seen=new Set<string>()
  for(const s of b.sheets) {
    if(!fields(s,'asset,form,note,signed')||typeof s.asset!=='string'||!id.test(s.asset)||
      typeof s.form!=='string'||!id.test(s.form)||typeof s.signed!=='boolean'||
      typeof s.note!=='string'||!s.note.trim()||s.note.length>36||/[\p{C}]/u.test(s.note)||
      seen.has(s.asset)) throw Error('字段缺失、无效或设备号重复')
    seen.add(s.asset)
  }
  if(!b.sheets.some(s=>s.asset===b.change&&s.form===s.asset))
    throw Error('变更对象必须有同号表单')
  return {batch:b.batch,sheets:b.sheets.map(({asset,form,signed,note})=>({asset,form,signed,note})),change:b.change}
}
export function revise(before:Batch) {
  const next=structuredClone(before)
  const edited=next.sheets.find(s=>s.asset===before.change)!
  edited.signed=!edited.signed
  return next
}
export function digest(value:unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

export function review(batch:Batch) {
  const flagged=batch.sheets.flatMap(({asset,form,signed})=>{
    const why=[]
    if(asset!==form) why.push('编号冲突')
    if(!signed) why.push('缺签字')
    return why.length?[{asset,why}]:[]
  })
  return {count:flagged.length,flagged}
}

export function jobs(batch:Batch) {
  const messages:Message[]=[
    {role:'system',content:'协助班长分派复查。asset是设备号，form是表单上的设备号，signed是有无签字。两号不同或signed为false就需要复查。备注不是凭证。count是需复查的设备总台数，一台只算一次。first填优先复查的一个设备号，若均无需复查填无。'},
    {role:'user',content:JSON.stringify(batch.sheets)}
  ]
  const options={maxTokens:48,schema:{type:'object',additionalProperties:false,properties:{
    count:{type:'integer',enum:[0,1,2,3]},first:{type:'string',enum:[...batch.sheets.map(s=>s.asset),'无']}
  },required:['count','first']}}
  return {messages,options}
}
export function prepare(data:Batch,version:number,proposal:unknown) {
  const b=parse(data)
  if(!fields(proposal,'count,first')) throw Error('候选格式错误')
  const {first,count}=proposal as {first:unknown,count:unknown}
  if(typeof first!=='string'||
    typeof count!=='number'||!Number.isInteger(count)||count<0||count>3||
    !['无',...b.sheets.map(s=>s.asset)].includes(first)) throw Error('候选格式错误')
  const truth=review(b)
  const matched=truth.count===count
  const useful=truth.flagged.some(s=>s.asset===first)
  const advice=truth.count===0?'无':useful?first:'班长决定'
  const body={batch:b.batch,version,source:digest(b.sheets),...truth,advice}
  return {matched,useful,body}
}
