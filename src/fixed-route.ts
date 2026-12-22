import { assess,renderRisk,verifyDraft } from './risk-case.ts'
import { type Run,draftFields,writeInstruction,evidenceLines,summarizeQuestion } from './inquiry-run.ts'

// 固定路径的两个读取动作和执行顺序都由产品指定。
export async function fixedRoute(run:Run) {
  const read=run.permit('fixed',['risk','numbers'])
  const packet={risk:read('risk'),numbers:read('numbers')}
  const gate=assess(packet)
  if(gate.status!=='ready') return gate
  const draft=await run.ask('writer',[
    {role:'system',content:writeInstruction},
    {role:'user',content:[evidenceLines(packet.numbers),evidenceLines(packet.risk),summarizeQuestion].join('\n')}
  ],draftFields)
  if(!verifyDraft(packet,draft)) return {status:'blocked' as const,where:'writer',draft}
  return {status:'review' as const,draft,report:renderRisk(packet,draft)}
}
