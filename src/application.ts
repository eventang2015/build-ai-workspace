import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { runTask } from './workspace.ts'
import { brief, inventory } from './coverage.ts'
import { openSnapshot } from './snapshot.ts'
import { checkScope, resolveOrder, type Subject } from './preferences.ts'
import { complete } from './model.ts'
import { schema } from './handoff.ts'

export class InvalidRequest extends Error {}
export class ReportDenied extends Error {}
export function parseReport(input:unknown) {
  if(!input || typeof input!=='object' || Array.isArray(input) ||
     Object.keys(input).some(k=>!['project','first'].includes(k))) throw new InvalidRequest('只接收项目和本次顺序')
  const {project,first}=input as Record<string,unknown>
  if(project!=='PAY' || (first!==undefined && first!=='risk' && first!=='total'))
    throw new InvalidRequest('项目或顺序不可用')
  return {project,first}
}

export function identifiers() {
  return {taskId:randomUUID(),draftId:randomUUID()}
}

export type Engine={mode:'qwen'|'fixed',invoke:typeof complete}
export const local:Engine={mode:'qwen',invoke:complete}

export function createReports(db:DatabaseSync,engine:Engine=local) {
  return async function generate(scope:Subject,input:unknown,ids=identifiers()) {
    const {project,first}=parseReport(input)
    if(scope.project!==project) throw new ReportDenied('无权生成')
    checkScope(scope)
    const pref=resolveOrder(db,scope,first)
    const snap=openSnapshot(db,scope,'C51')
    const items=inventory(db,scope)
    function check() {
      const latest=openSnapshot(db,scope,'C51')
      if(!isDeepStrictEqual(latest.live,snap.live) || !isDeepStrictEqual(items,inventory(db,scope)) ||
         !isDeepStrictEqual(pref,resolveOrder(db,scope,first))) throw new ReportDenied('请重新核对范围')
    }

    // 旧 Skill 只提供阻塞事实。新指标来自独立事件表。
    const status=await runTask({kind:'draft',sample:'pay'},async(messages,schema,signal)=>{
      check()
      return (await engine.invoke(messages,{schema,signal})).content
    })
    check()
    const detail=snap.sources.find(r=>r.id==='D')
    const issue=status.markdown?.split('\n').find(line=>line.startsWith('- PAY-103 · '))
    if(!issue || !detail || detail.body!=='PAY-103 阻塞 脱敏回调样本已延期。' ||
       issue!=='- PAY-103 · 脱敏回调样本已延期。 [D v'+detail.version+']') throw Error('阻塞记录与快照不一致')

    const result=await brief(db,scope,
      messages=>{check();return engine.invoke(messages,{maxTokens:64})},
      async messages=>{check();return (await engine.invoke(messages,{schema})).content})
    check()
    const missing=result.results.filter(r=>r.status!=='成功').map(({file,status,reason})=>({file,status,reason}))
    const sources=[...new Set([...snap.sources,...result.results.filter(r=>r.status==='成功')]
      .map(r=>r.id+'@'+r.version))].sort()
    const {summary,risk,documents}=result.sections
    const risks=[...risk,result.answer.markdown.split('\n').at(-1)!]
    const markdown=['# PAY 周报（私稿）',...(pref.first==='risk'?[...risks,summary]:[summary,...risks]),
      ...documents].join('\n')
    return {...ids,project,mode:engine.mode,snapshot:snap.id,count:snap.current.count,
      sources,missing,preference:pref,markdown,checks:{handoff:result.answer.errors,weekly:result.accepted}}
  }
}
