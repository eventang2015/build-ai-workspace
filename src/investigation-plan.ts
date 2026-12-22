import type { Engine } from './application.ts'
import type { Message } from './model.ts'
import { InvalidRequest } from './errors.ts'
import { measureChat } from './tokenizer.ts'

export const tools={
  ticket:{source:'D',question:'工单能确认什么阻塞？'},
  minutes:{source:'MIN',question:'项目纪要约定谁在何时交样？'}
} as const
export type Tool=keyof typeof tools
export type Budget={tokens:number,queries:number}
export const ceiling:Budget={tokens:768,queries:2}
const reserve=48

export function limits(value:unknown):Budget {
  const {tokens,queries}=value as Partial<Budget>??{}
  if(typeof tokens!=='number'||!Number.isSafeInteger(tokens)||tokens<1||tokens>ceiling.tokens||
     typeof queries!=='number'||!Number.isSafeInteger(queries)||queries<1||queries>ceiling.queries)
    throw new InvalidRequest('调查上限为 768 token 和两次查询')
  return {tokens,queries}
}

export function question(checked?:string):Message[] {
  return [
    {role:'system',content:'你是 PAY 延期调查员。选下一步工具，只返回 JSON。ticket 查工单阻塞，minutes 查纪要交付约定，stop 表示无需再查。每次只提议一步，不得断言原因。'},
    {role:'user',content:checked?
      '已核工单 D「'+checked+'」。仍缺交样人和交付日期，请申请补查项目纪要中的交付约定。':
      'T17 联调计划推迟。现在只申请核对 PAY-103 工单的阻塞记录，后续再考虑补证。'}
  ]
}

const schema={type:'object',properties:{tool:{type:'string',enum:['ticket','minutes','stop']}},
  required:['tool'],additionalProperties:false}

export function route(content:string,checked:boolean):Tool {
  let raw
  try {raw=JSON.parse(content)}
  catch {throw new InvalidRequest('计划不是 JSON')}
  if(!raw || typeof raw!=='object'||Object.keys(raw).join()!=='tool'||
     raw.tool!==(checked?'minutes':'ticket'))
    throw new InvalidRequest('没有获得可执行的下一步，请人工核对')
  return raw.tool as Tool
}

export async function proposeStep(engine:Engine,budget:Budget,spent:number,checked?:string,
  measure=measureChat) {
  const {tokens,queries}=limits(budget)
  if(queries<=Number(!!checked)) throw new InvalidRequest('查询次数已用尽')
  const messages=question(checked)
  const input=await measure(messages)
  if(input+reserve>2048 || input+reserve+spent>tokens)
    throw new InvalidRequest('剩余令牌不足，未发送计划请求')
  const result=await engine.invoke(messages,{schema,maxTokens:reserve})
  const usage=result.usage as {prompt_tokens:number,completion_tokens:number}
  if(result.finish!=='stop'||!usage||usage.prompt_tokens!==input||
    !Number.isSafeInteger(usage.completion_tokens)||usage.completion_tokens<1||usage.completion_tokens>reserve)
    throw new InvalidRequest('计划未完成或用量无法核对')
  const tool=route(result.content,!!checked)
  return {tool,...tools[tool],input,reserve,output:usage.completion_tokens,raw:result.content}
}
