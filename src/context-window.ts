import type { DatabaseSync } from 'node:sqlite'
import { readableChunks } from './chunks.ts'
import { team } from './library.ts'
import { execute, review, type Plan } from './context.ts'
import { actual, assemble, pack, type Counter, type Turn } from './budget.ts'
import { measureChat } from './tokenizer.ts'
import { complete } from './model.ts'

export const reserve=128
type Pair=Turn['history'][number]
type Mode='direct'|'budget'

function extra(db:DatabaseSync):Pair[] {
  return readableChunks(db,team,'line').filter(c=>c.id==='REQ' && c.text.includes('退款记录')).map(c=>[
    {role:'user',content:'另一个话题的附件 ['+c.key+'] '+c.text},
    {role:'assistant',content:'收到退款材料。'}
  ])
}

// 此处仅对内容完全相同、无副作用的已核话题轮次去重，保留最后一次。
export function uniqueTopics(history:Pair[]) {
  const seen=new Set<string>()
  const kept:Pair[]=[]
  for(const pair of history.toReversed()) {
    const key=JSON.stringify(pair)
    if (!seen.has(key)) {seen.add(key);kept.push(pair)}
  }
  return kept.reverse()
}

export async function breakdown(turn:Turn,measure:Counter=measureChat) {
  const fields=JSON.parse(turn.question.content)
  const included:Record<string,unknown>={}
  const costs:{part:string,tokens:number}[]=[]
  let previous=0
  for (const key of ['',...Object.keys(fields)]) {
    if (key) included[key]=fields[key]
    const question={...turn.question,content:JSON.stringify(included)}
    const tokens=await measure(assemble({...turn,question},[]))
    costs.push({part:key||'系统与空请求模板',tokens:tokens-previous})
    previous=tokens
  }
  return costs
}

export async function fit(turn:Turn,extras:Pair[],mode:Mode,window:number,measure:Counter=measureChat) {
  if (!Number.isSafeInteger(window) || window<1) throw Error('窗口无效')
  const required=await measure(assemble(turn,[]))
  const topics=await measure(assemble(turn))
  const direct=[...extras,...turn.history]
  const full=await measure(assemble(turn,direct))
  const cost={required,history:topics-required,attachments:full-topics,full}
  if (required+reserve>window) return {cost,error:'必需证据放不下，请缩小任务范围'} as const
  if (mode==='direct') {
    if (full+reserve>window) return {cost,error:'直接拼接超限，未调用生成'} as const
    return {cost,history:direct,tokens:full,dropped:0} as const
  }
  const unique=uniqueTopics(turn.history)
  const packed=await pack({...turn,history:unique},window,reserve,measure)
  if (!packed.messages) return {cost,error:'必需证据放不下，请缩小任务范围'} as const
  const history=unique.slice(packed.dropped)
  return {cost,history,tokens:packed.tokens,dropped:direct.length-history.length} as const
}

export async function bounded(db:DatabaseSync,plan:Plan,mode:Mode,repeats:number,window:number,
  measure:Counter=measureChat,send=complete) {
  if (!Number.isSafeInteger(repeats) || repeats<0 || repeats>100) throw Error('演练轮数无效')
  await review(db,plan)
  const attachments=extra(db)
  const turn={...plan.turn,history:Array.from({length:repeats},()=>plan.turn.history).flat()}
  const extras=Array.from({length:repeats},()=>attachments).flat()
  const start=performance.now()
  const selected=await fit(turn,extras,mode,window,measure)
  const prepareMs=Math.round(performance.now()-start)
  const meta={mode,repeats,window,reserve,prepareMs,cost:selected.cost}
  if (!selected.history) return {...meta,calls:0 as const,error:selected.error}
  const ready={...plan,turn:{...turn,history:selected.history}}
  function checkExtra() {
    if (mode==='direct' && repeats && JSON.stringify(extra(db))!==JSON.stringify(attachments)) {
      throw Error('附件已变更，重新装配')
    }
  }
  const response=await execute(db,ready,async (messages,options)=>{
    checkExtra()
    if (options.maxTokens!==reserve || selected.tokens+reserve>window) throw Error('请求与预算不符')
    return send(messages,options)
  })
  checkExtra()
  const usage=actual(response.usage,response.finish)
  if (usage.input!==null && usage.input!==selected.tokens) throw Error('输入计数与运行器不一致')
  return {...meta,calls:1 as const,tokens:selected.tokens,dropped:selected.dropped,usage,response}
}
