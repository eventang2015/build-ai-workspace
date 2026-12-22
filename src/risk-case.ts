import { isDeepStrictEqual } from 'node:util'
import { InvalidRequest } from './errors.ts'
import { range,type Period } from './weekly.ts'
import type { Fact } from './editions.ts'

export type Risk={period:Period,facts:Fact[]}
export type Numbers={period:Period,count:number,source:Fact}
export type Packet={risk:Risk,numbers:Numbers}
export type Source=keyof Packet

export function assess({risk,numbers}:Packet) {
  range(risk.period)
  range(numbers.period)
  const ids=risk.facts.map(f=>f.ref.id)
  const timing=['project','start','end','asOf'] as const
  const conflicts=timing.filter(k=>risk.period[k]!==numbers.period[k]).map(k=>({
    field:k,risk:{ids,value:risk.period[k]},numbers:{ids:[numbers.source.ref.id],value:numbers.period[k]}
  }))
  if(conflicts.length) return {status:'conflict' as const,conflicts}
  const lookup=(id:string)=>risk.facts.find(f=>f.ref.id===id)
  const minute=lookup('MIN')
  if(new Set(ids).size!==ids.length||ids.some(id=>!['D','MIN','T17-E1'].includes(id))||
    [...risk.facts,numbers.source].some(f=>f.ref.version!==1||!f.ref.locator.trim())||
    numbers.source.ref.id!=='NOW'||!Number.isSafeInteger(numbers.count)||numbers.count<0||
    numbers.source.text!=='本周首次完成'+numbers.count+'项。'||
    lookup('D')?.text!=='PAY-103 阻塞 脱敏回调样本已延期。'||
    lookup('T17-E1')?.text!=='T17 联调计划推迟。'||
    (minute&&minute.text!=='PAY-103。测试组须在12月22日前提供脱敏回调样本。'))
    throw new InvalidRequest('来源与本期任务不符')
  if(!minute) return {status:'missing' as const,missing:['MIN']}
  return {status:'ready' as const,expected:{count:numbers.count,owner:'测试组',reason:'未核实'}}
}

// 写作结果和审核结论都不能替代确定性的事实检查。
export function verifyDraft(packet:Packet,draft:unknown) {
  const result=assess(packet)
  return result.status==='ready'&&isDeepStrictEqual(draft,result.expected)
}

export function renderRisk(packet:Packet,draft:unknown) {
  if(!verifyDraft(packet,draft)) throw new InvalidRequest('不能交付未核实的风险稿')
  const lines=[packet.numbers.source,...packet.risk.facts]
  return {lines:lines.map(f=>f.text+' ['+f.ref.id+' v'+f.ref.version+']'),
    unknown:'延期原因未核实。',period:packet.numbers.period,sources:lines.map(f=>f.ref)}
}
