import type { DatabaseSync } from 'node:sqlite'
import { choose } from './skills.ts'
import { demoSession, dispatch, toolNames, type ReadTool } from './tools.ts'
import { count } from './report.ts'
import { readableChunks } from './chunks.ts'
import { indexBM25 } from './bm25.ts'
import { team } from './library.ts'
import { binding } from './handoff.ts'
import { checkScope, type Subject } from './preferences.ts'
import { formatState, type Detail } from './format.ts'
import { assemble, type Turn } from './budget.ts'
import { complete } from './model.ts'

type Request = {
  scope:Subject, task:string, once?:Detail, history:{user:string,project:string,kind:string,text:string}[]
}
type Claim = {owner:string,due:string,source:string}
type Citation = {id:string,key:string,text:string}

function minutes(db:DatabaseSync) {
  const docs=readableChunks(db,team,'line').filter(c=>c.id==='MIN' || c.id==='JOINT')
  // 只查两份获批纪要，枚举所有编号命中，不能靠取第一名消除冲突。
  const candidates=indexBM25(docs)('PAY-103')
  const refs:Citation[]=[]
  const claims:Claim[]=[]
  for (const {chunk} of candidates) {
    const id='M'+(refs.length+1)
    const claim=binding({id,project:'PAY',text:chunk.text})
    if (claim.source==='无') continue
    refs.push({id,key:chunk.key,text:chunk.text})
    claims.push(claim)
  }
  const first=claims[0]
  const conflict=claims.some(c=>c.owner!==first.owner || c.due!==first.due)
  const claim:Claim=conflict?{owner:'待核实',due:'待核实',source:refs.map(r=>r.id).join('、')}:
    first??{owner:'未核实',due:'未核实',source:'无'}
  return {refs,conflict,claim}
}

async function latest(read:ReadTool,allowed:readonly (typeof toolNames)[number][]) {
  const list=await dispatch(demoSession,{name:'listTickets',args:{project:'PAY'}},read,allowed)
  if (list.status!=='ok' || !Array.isArray(list.data)) throw Error('未取得工单列表')
  const facts=count(list.data)
  if (facts.blocked.length!==1 || facts.blocked[0]!=='PAY-103') throw Error('需重新核对阻塞范围')
  const result=await dispatch(demoSession,{name:'getTicket',args:{project:'PAY',id:'PAY-103'}},read,allowed)
  if (result.status!=='ok' || Array.isArray(result.data) || result.data.id!==facts.blocked[0] ||
      result.data.status!=='阻塞' || result.data.source!=='D' ||
      !Number.isSafeInteger(result.data.version) || result.data.version<1) throw Error('无法核对最新详情')
  const ticket=result.data
  return {facts,ticket}
}

export async function prepare(db:DatabaseSync,request:Request,read:ReadTool) {
  const {scope,task,once,history}=request
  checkScope(scope)
  if (scope.project!=='PAY') throw Error('周报只支持 PAY 项目')
  const skill=choose(task,[...toolNames],{},2)
  if (skill?.id!=='weekly') throw Error('请明确要求周报')
  const {facts,ticket}=await latest(read,skill.allowed)
  const pref=formatState(db,scope)
  const style=once??pref.detail??'明细'
  const evidence=minutes(db)
  const audit=[
    {kind:'任务',decision:'采用本轮周报请求'},
    {kind:'技能',decision:skill.file+' '+skill.hash},
    {kind:'工单',decision:ticket.source+' v'+ticket.version+' 当前列表与详情一致'},
    {kind:'详略',decision:once?'本次'+once+(pref.detail?'覆盖已存'+pref.detail:''):pref.detail?'本人已确认'+style:'默认明细'},
    {kind:'纪要',decision:evidence.conflict?'同级冲突，保留双方，待核实':
      evidence.refs.length?'回查当前版':'缺证据，未核实'}
  ]
  const pairs:Turn['history']=[]
  for (const item of history) {
    if (item.user!==scope.user || item.project!==scope.project) {
      audit.push({kind:'历史',decision:'范围不符，舍弃'})
    } else if (item.kind==='topic' && item.text==='这周只讨论 PAY 交接。') {
      pairs.push([{role:'user',content:item.text},{role:'assistant',content:'已明确话题。'}])
      audit.push({kind:'历史',decision:'保留当前话题'})
    } else {
      audit.push({kind:'历史',decision:'不具备当前事实效力，舍弃'})
    }
  }
  const turn:Turn={
    system:{role:'system',content:skill.instruction+
      ' 只输出 JSON。先复制统计。owner、due 和 source 三项仅从交样材料提取，不能用工单凭证。'+
      ' 例如 [M7] 质检组须在10月5日前提供样本，输出 owner 为质检组、due 为10月5日前、source 为 M7。'},
    history:pairs,
    question:{role:'user',content:JSON.stringify({任务:task,详略:style,统计:facts,
      工单:{编号:ticket.id,状态:ticket.status,说明:ticket.note,凭证:ticket.source+' v'+ticket.version},
      交样材料:evidence.refs,
      判定:evidence.conflict?'同级冲突。owner 和 due 均写待核实，source 依次写全部段号，用顿号分隔。':
        evidence.refs.length?'采用现行纪要的负责组、期限（含前字）和段号。':'没有交样材料。owner 和 due 均写未核实，source 写无。'})}
  }
  const refresh=()=>latest(read,skill.allowed)
  return {turn,audit,refresh,scope:{...scope},pref,style,facts,ticket,evidence}
}

export type Plan=Awaited<ReturnType<typeof prepare>>
export const schema={type:'object',additionalProperties:false,required:['done','blocked','owner','due','source'],
  properties:{done:{type:'integer'},blocked:{type:'array',items:{type:'string'},maxItems:3},
    owner:{type:'string'},due:{type:'string'},source:{type:'string'}}}

export function inspect(plan:Plan,content:string,finish:unknown) {
  if (finish!=='stop') return ['未完整生成']
  let answer
  try {answer=JSON.parse(content)} catch {return ['格式错误']}
  const expected={...plan.facts,...plan.evidence.claim}
  if (!answer || Object.keys(answer).sort().join()!==Object.keys(expected).sort().join()) return ['字段错误']
  return (Object.keys(expected) as (keyof typeof expected)[]).filter(k=>
    JSON.stringify(answer[k])!==JSON.stringify(expected[k]))
}

export function render(plan:Plan) {
  const {ticket,facts,style,evidence}=plan
  const {claim,refs}=evidence
  const state='完成数：'+facts.done+' · 阻塞编号：'+ticket.id+' ['+ticket.source+' v'+ticket.version+']'
  const note=style==='明细'?'\n- '+ticket.note:''
  const follow='交样责任：'+claim.owner+' · 期限：'+claim.due+
    (claim.source==='无'?'':' ['+claim.source+']')
  const footnotes=refs.map(r=>'['+r.id+'] '+r.key+(style==='明细'?' '+r.text:''))
  return ['# PAY 周报（待复核）',state+note,follow,...footnotes].join('\n')
}

export async function review(db:DatabaseSync,plan:Plan) {
  const current=await plan.refresh()
  if (JSON.stringify(current)!==JSON.stringify({facts:plan.facts,ticket:plan.ticket})) {
    throw Error('工单已变化，请重新装配')
  }
  if (JSON.stringify(minutes(db))!==JSON.stringify(plan.evidence) ||
      JSON.stringify(formatState(db,plan.scope))!==JSON.stringify(plan.pref)) {
    throw Error('证据或偏好已变化，请重新装配')
  }
}

export async function execute(db:DatabaseSync,plan:Plan,send=complete) {
  await review(db,plan)
  const messages=assemble(plan.turn)
  const start=performance.now()
  const reply=await send(messages,{schema,maxTokens:128})
  const ms=Math.round(performance.now()-start)
  await review(db,plan)
  return {messages,...reply,ms,errors:inspect(plan,reply.content,reply.finish),markdown:render(plan)}
}
