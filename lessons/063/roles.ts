import { isDeepStrictEqual } from 'node:util'
import type { Risk,Numbers,Packet } from '../../src/risk-case.ts'
import { assess,renderRisk,verifyDraft } from '../../src/risk-case.ts'
import { type Run,fields,countField,ownerField,reasonField,draftFields,writeInstruction } from '../../src/inquiry-run.ts'

// 各自只拿到一个已授权的读取函数和一套从空白开始的消息。
async function investigate(ask:Run['ask'],read:()=>Risk) {
  const evidence=read()
  const quotes=evidence.facts.map(f=>'['+f.ref.id+' v'+f.ref.version+'] '+f.text)
  const answer=await ask('risk',[
    {role:'system',content:'从原文逐字提取，返回 JSON。reason 只接受有因果证据的延期原因，缺证填未核实。owner 填负责提供样本的小组名称。'},
    {role:'user',content:quotes.join('\n')+'\n根据纪要，哪个组须提供脱敏回调样本？请把该组名字填入 owner。'}
  ],fields({owner:ownerField,reason:reasonField}))
  return {evidence,answer}
}

async function tally(ask:Run['ask'],read:()=>Numbers) {
  const evidence=read()
  const answer=await ask('numbers',[
    {role:'system',content:'只核对计数。提取首次完成项数为整数 count，勿把日期当作数量。只输出 JSON。'},
    {role:'user',content:JSON.stringify(evidence)}
  ],fields({count:countField}))
  return {evidence,answer}
}

export async function inspectDraft(ask:Run['ask'],packet:Packet,draft:unknown) {
  const quotes=[packet.numbers.source,...packet.risk.facts].map(f=>'['+f.ref.id+' v'+f.ref.version+'] '+f.text)
  return ask('reviewer',[
    {role:'system',content:'核对候选稿和以下原文。count 是首次完成数，owner 是须提供样本的小组，reason 是已证实的延期原因。原文没说因果时，未核实是正确标注。三项都符合原文则 accept 为 true，任一不符则为 false。'},
    {role:'user',content:quotes.join('\n')+'\n候选稿：'+JSON.stringify(draft)+'\n这三项是否全部正确？只输出 JSON。'}
  ],fields({accept:{type:'boolean'}}))
}

export async function multi(run:Run,simulateTimeout=false) {
  const risk=run.permit('risk',['risk'])
  const numbers=run.permit('numbers',['numbers'])
  const a=await investigate(run.ask,()=>risk('risk'))
  if(simulateTimeout) return {status:'timeout' as const,branch:'numbers',simulated:true,risk:a}
  const b=await tally(run.ask,()=>numbers('numbers'))
  const branches={risk:a,numbers:b}
  const packet={risk:a.evidence,numbers:b.evidence}
  const gate=assess(packet)
  if(gate.status!=='ready') return {...gate,branches}
  const {count,...riskFields}=gate.expected
  if(!isDeepStrictEqual(a.answer,riskFields)||!isDeepStrictEqual(b.answer,{count}))
    return {status:'blocked' as const,where:'branches',branches}
  const draft=await run.ask('writer',[
    {role:'system',content:writeInstruction},
    {role:'user',content:JSON.stringify({risk:a.answer,numbers:b.answer})}
  ],draftFields)
  const review=await inspectDraft(run.ask,packet,draft)
  if(!verifyDraft(packet,draft)||!isDeepStrictEqual(review,{accept:true}))
    return {status:'blocked' as const,where:'review',branches,draft,review}
  return {status:'review' as const,branches,draft,review,report:renderRisk(packet,draft)}
}
