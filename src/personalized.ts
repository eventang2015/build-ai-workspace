import { count, readTickets } from './report.ts'
import { arrange, resolveOrder, type Subject } from './preferences.ts'
import type { DatabaseSync } from 'node:sqlite'
import type { runTask } from './workspace.ts'

// 只有演练中的 PAY 成员可用工单服务。对照项目直接统计自己的独立文件。
export function opsReport() {
  const rows = readTickets('lessons/036/ops.json')
  if (!rows.every(r=>r.id.startsWith('OPS-'))) throw Error('项目样本不符')
  const facts=count(rows)
  return ['# OPS 周报（私稿）','完成数：'+facts.done,'阻塞编号：'+(facts.blocked.join('、')||'无'),
    '来源：ops.json'].join('\n')
}

export async function personalized(db:DatabaseSync,scope:Subject,run:typeof runTask,once?:string) {
  const choice = resolveOrder(db,scope,once)
  const verified = scope.project==='OPS' ? opsReport() :
    (await run({kind:'draft',sample:'pay'})).markdown
  if (!verified || !verified.startsWith('# '+scope.project+' ')) throw Error('项目周报不可用')
  return {...scope,...choice,markdown:arrange(verified,choice.first)}
}
