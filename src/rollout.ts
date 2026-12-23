import { createHash } from 'node:crypto'
import { gateway,type Demand,type Controls } from './gateway.ts'
import type { complete,Message } from './model.ts'
import manifest from '../lessons/095/registry.json' with {type:'json'}

type Runtime=Pick<typeof manifest,'model'|'template'|'window'>
type Card=typeof manifest.stable
type Mode='stable'|'canary'|'blocked'|'expanded'
export type Pair={id:string,a:boolean,b:boolean}
export function digest(s:string) {return createHash('sha256').update(s).digest('hex')}
const expected=structuredClone(manifest)
export function bucket(task:string) {
  if(!/^[a-zA-Z0-9_-]{1,96}$/.test(task)) throw Error('任务编号不合规')
  return Number.parseInt(digest(task).slice(0,8),16)%100
}

export function review(pairs:Pair[]) {
  const ok=pairs.length===expected.high.length&&expected.high.every(id=>pairs.some(p=>
    p.id===id&&typeof p.a==='boolean'&&typeof p.b==='boolean'))
  if(!ok) throw Error('高风险对照不完整')
  const stableMissed=pairs.filter(p=>!p.a).length
  const missed=pairs.filter(p=>!p.b).length
  return {stableMissed,missed,pass:missed<=expected.maxMissed&&missed-stableMissed<=expected.maxIncrease}
}

function render(card:Card,messages:Message[]):Message[] {
  if(!messages.length) throw Error('空消息')
  if(!card.prefix) return messages
  const [first,...rest]=messages
  const role='system'
  return first.role===role?[{role,content:card.prefix+'\n'+first.content},...rest]:
    [{role,content:card.prefix},...messages]
}

export function rollout(runtime:Runtime) {
  const {model,template,window}=runtime
  if(model!==expected.model||template!==expected.template||window!==expected.window)
    throw Error('稳定版运行环境不匹配')
  const events:{mode:Mode,reason:string}[]=[]
  const requests:{task:string,slot:number,version:string,model:string,template:string,window:number,
    prompt:string,input:string,temperature:number,seed:number}[]=[]
  let mode:Mode='stable'
  let epoch=0
  function change(next:Mode,reason:string) {
    mode=next
    epoch++
    events.push({mode,reason})
  }
  function open(candidate:unknown) {
    if(mode!=='stable') throw Error('请先恢复稳定版')
    // 只加载与随课登记文件相同的配置。新版本需要单独审查并更新登记。
    if(JSON.stringify(candidate)!==JSON.stringify(expected)) {
      change('blocked','配置加载失败')
      throw Error('配置加载失败')
    }
    change('canary','按任务编号分流')
  }
  function expand(pairs:Pair[]) {
    if(mode!=='canary') throw Error('不允许扩大')
    let result
    try {result=review(pairs)}
    catch(error) {change('blocked','证据不足');throw error}
    change(result.pass?'expanded':'blocked',result.pass?'门槛通过':'漏报超限')
    return result
  }
  function restore() {change('stable','切回稳定版')}

  function route(task:string,demand:Demand,authorize:()=>void,controls:Controls) {
    const slot=bucket(task)
    const candidate=mode==='expanded'||(mode==='canary'&&slot<expected.percent)
    const card=candidate?expected.candidate:expected.stable
    const {version,temperature,seed}=card
    const start=epoch
    function check() {
      authorize()
      if(start!==epoch) throw Error('配置已切换，请重新发起任务')
    }
    const send=controls.send
    if(!send) throw Error('缺少推理入口')
    const plan=gateway(demand,check,{...controls,send:async(messages,options,timeout)=>{
      check()
      requests.push({task,slot,version,model,template,window,temperature,seed,
        prompt:digest(card.prefix),input:digest(JSON.stringify(messages))})
      return send(messages,{...options,sample:{temperature,seed,cachePrompt:false}},timeout)
    }})
    const invoke:typeof complete=(messages,options,timeout)=>plan.invoke(render(card,messages),options,timeout)
    return {...plan,invoke}
  }
  return {open,expand,restore,route,history:()=>structuredClone({mode,events,requests})}
}
