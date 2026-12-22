import { complete,type Message } from './model.ts'
import { measureChat } from './tokenizer.ts'
import { actual } from './budget.ts'
import { InvalidRequest } from './errors.ts'

export const profiles={
  compact:{window:512,output:64},
  full:{window:2048,output:128}
} as const
type Profile=keyof typeof profiles
type Problem='unavailable'|'limited'
export type Demand={kind:'chat'|'investigation'|'weekly',scope:'sample'|'team'|'restricted',
  policy:'fixed'|'adaptive',tokens:number,attempts:number}
type Status=Problem|'unsupported'|'budget'|'sent'|'complete'|'stopped'
export type Attempt={
  kind:Demand['kind'],policy:Demand['policy'],profile:Profile,window:number,cap:number,
  measured:number,ms:number,input:number|null,output:number|null,status:Status,
  externalBill:null,simulated:boolean
}
export type Controls={measure?:typeof measureChat,send?:typeof complete,simulate?:(p:Profile)=>Problem|undefined,
  record?:(item:Attempt)=>void}

export function gateway(request:Demand,authorize:()=>void,controls:Controls={}) {
  const {kind,scope,policy,tokens,attempts}=request
  if(!['chat','investigation','weekly'].includes(kind)||!['sample','team','restricted'].includes(scope)||
     !['fixed','adaptive'].includes(policy)||!Number.isSafeInteger(tokens)||tokens<=0||
     !Number.isSafeInteger(attempts)||attempts<1||attempts>2)
    throw new InvalidRequest('模型调用配置无效')
  const measure=controls.measure??measureChat
  const send=controls.send??complete
  const logs:Attempt[]=[]
  let remaining=tokens
  const invoke:typeof complete=async(messages:Message[],options,timeout)=>{
    const requested=options.maxTokens
    if(requested!==undefined&&(!Number.isSafeInteger(requested)||requested<1))
      throw new InvalidRequest('输出上限不合法')
    const check=()=>{options.signal?.throwIfAborted();authorize()}
    check()
    const measured=await measure(messages)
    if(!Number.isSafeInteger(measured)||measured<=0) throw new InvalidRequest('无法核对输入长度')
    const small=kind!=='investigation'&&measured<=200&&measured+(requested??profiles.compact.output)<=profiles.compact.window
    const order:Profile[]=policy==='fixed'||scope==='restricted'?['full']:
      small?['compact','full']:['full','compact']
    for(const profile of order.slice(0,attempts)) {
      check()
      const {window,output}=profiles[profile]
      const cap=requested??output
      const start=performance.now()
      const log:Attempt={kind,policy,profile,window,cap,measured,ms:0,input:null,output:null,status:'stopped',
        externalBill:null,simulated:false}
      try {
        if(cap>output||measured+cap>window) {log.status='unsupported';continue}
        if(measured+cap>remaining) {
          log.status='budget'
          throw new InvalidRequest('模型额度不足，未发送')
        }
        const problem=controls.simulate?.(profile)
        if(problem) {log.status=problem;log.simulated=true;continue}
        // 一旦进入推理调用，未知结果保留全部预留，不能自动改用另一配置。
        check()
        remaining-=measured+cap
        log.status='sent'
        const result=await send(messages,{...options,maxTokens:cap},timeout)
        const usage=actual(result.usage,result.finish)
        log.input=usage.input
        log.output=usage.output
        if(usage.input!==measured||!usage.output||usage.output>cap||usage.truncated!==false)
          throw new InvalidRequest('生成未完整结束或用量不符，停止')
        remaining+=cap-usage.output
        check()
        log.status='complete'
        return result
      } finally {
        log.ms=Math.round((performance.now()-start)*1000)/1000
        logs.push(log)
        controls.record?.({...log})
      }
    }
    throw new InvalidRequest('可用配置不足，未生成，请检查资料范围和额度')
  }
  return {invoke,logs,remaining:()=>remaining}
}
