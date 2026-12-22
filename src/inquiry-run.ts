import { InvalidRequest } from './errors.ts'
import { measureChat } from './tokenizer.ts'
import type { Engine } from './application.ts'
import type { Message } from './model.ts'
import type { Packet,Source } from './risk-case.ts'

export const budget={queries:2,calls:6,tokens:4096,perCall:64} as const
export function fields(properties:Record<string,object>) {
  return {type:'object',properties,required:Object.keys(properties),additionalProperties:false}
}

export function runContext(packet:Packet,engine:Engine,measure=measureChat) {
  let spent=0
  const tools:{role:string,source:Source}[]=[]
  const calls:{role:string,messages:Message[],raw:string,input:number,output:number,ms:number}[]=[]
  function permit<S extends Source>(role:string,permitted:S[]) {
    return (source:S)=>{
      if(!permitted.includes(source)||tools.length>=budget.queries||tools.some(t=>t.source===source))
        throw new InvalidRequest('没有此工具或查询次数已用尽')
      tools.push({role,source})
      return structuredClone(packet[source])
    }
  }
  async function ask(role:string,messages:Message[],schema:object) {
    const input=await measure(messages)
    if(input+budget.perCall>2048||spent+input+budget.perCall>budget.tokens||calls.length>=budget.calls)
      throw new InvalidRequest('调查预算不足')
    const start=performance.now()
    const result=await engine.invoke(messages,{schema,maxTokens:budget.perCall})
    const ms=Math.round(performance.now()-start)
    const usage=result.usage as {prompt_tokens:number,completion_tokens:number}
    if(!usage || usage.prompt_tokens!==input || !Number.isSafeInteger(usage.completion_tokens)||
      usage.completion_tokens<1||usage.completion_tokens>budget.perCall)
      throw new InvalidRequest('调查用量无法核对')
    const output=usage.completion_tokens
    spent+=input+output
    calls.push({role,messages:structuredClone(messages),raw:result.content,input,output,ms})
    if(result.finish!=='stop') throw new InvalidRequest('输出未完整结束')
    try {return JSON.parse(result.content) as unknown}
    catch {throw new InvalidRequest('输出格式错误')}
  }
  return {permit,ask,tools,calls,usage:()=>spent}
}
export type Run=ReturnType<typeof runContext>
export const countField={type:'integer',minimum:0}
export const ownerField={type:'string',enum:['测试组','产品组','未核实']}
export const reasonField={type:'string',enum:['未核实','样本延期','规则变化']}
export const draftFields=fields({count:countField,owner:ownerField,reason:reasonField})
export const writeInstruction='按材料输出 JSON。count 是本周首次完成项数，owner 是承诺交样的小组，reason 是联调延期的已证实原因。交样约定或同时延期不证明因果，原因缺证填未核实。'
