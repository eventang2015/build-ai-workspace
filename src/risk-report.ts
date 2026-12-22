import { isDeepStrictEqual } from 'node:util'
import type { DatabaseSync } from 'node:sqlite'
import type { Engine } from './application.ts'
import { detail } from './desk-flow.ts'
import { member } from './team.ts'
import { businessFacts,transaction } from './snapshot.ts'
import { weeklyFacts } from './editions.ts'
import { findMinute } from './workflow.ts'
import { inquiry,execute } from './investigation.ts'
import { VersionConflict } from './wording.ts'
import { InvalidRequest,ReportDenied } from './errors.ts'
import { runContext } from './inquiry-run.ts'
import { single } from './single-route.ts'
import type { Packet } from './risk-case.ts'

export function initRiskReports(db:DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS risk_reports(
    task TEXT PRIMARY KEY REFERENCES studies(task),step TEXT NOT NULL,
    state TEXT NOT NULL CHECK(state IN('running','blocked','submitted')),
    response TEXT CHECK(response IS NULL OR json_valid(response))
  ) STRICT`)
}

function authorized(db:DatabaseSync,token:string,task:string,id:string) {
  const study=inquiry(db,token,task)
  const next=study?.steps[1]
  if(!study||study.phase!=='proposed'||study.queries!==1||study.budget.queries!==2||
      study.spent>study.budget.tokens||next?.id!==id||next.tool!=='minutes'||next.read)
    throw new InvalidRequest('没有获准的调查步骤')
  const scope=member(db,token,'PAY')
  const {current,sources,live}=businessFacts(db,scope)
  const [now,ticket,event]=sources
  if(ticket.body!==study.steps[0].read?.text||typeof event.body!=='string')
    throw new VersionConflict()
  const minute=findMinute(db,token,'MIN')
  const facts=[{text:ticket.body,ref:{id:ticket.id,version:ticket.version,locator:'工单记录'}},
    minute,{text:event.body,ref:{id:event.id,version:event.version,locator:'联调记录'}}]
  const packet:Packet={risk:{period:current.period,facts},
    numbers:{period:current.period,count:current.count,source:weeklyFacts(current,now).summary}}
  return {packet,live}
}

// 只在明确批准查阅、交叉核对和写回之后进入。恢复时不重发已经登记的生成请求。
export async function report(db:DatabaseSync,token:string,task:string,body:unknown,engine:Engine,
  measure?:Parameters<typeof runContext>[2]) {
  if(!body||typeof body!=='object'||Object.keys(body).sort().join()!=='confirm,id,report'||
    !('confirm' in body)||body.confirm!==true||!('report' in body)||body.report!==true||
    !('id' in body)||typeof body.id!=='string') throw new InvalidRequest('请确认调查和核数范围')
  const {id}=body
  const start=transaction(db,()=>{
    const study=inquiry(db,token,task)
    if(!study) throw new ReportDenied()
    const claim=db.prepare("INSERT INTO risk_reports VALUES(?,?,'running',NULL) ON CONFLICT DO NOTHING").run(task,id)
    if(claim.changes!==1) throw new InvalidRequest('核对已登记，请刷新并检查状态')
    return authorized(db,token,task,id)
  })
  try {
    const run=runContext(start.packet,engine,measure,()=>transaction(db,()=>{
      // 两次选工具和一次写作之间可能改权。检查时不重新请求模型。
      const study=inquiry(db,token,task)
      if(study?.phase!=='proposed'||study.steps[1]?.id!==id||
        !isDeepStrictEqual(businessFacts(db,member(db,token,'PAY')).live,start.live))
        throw new VersionConflict()
    }))
    const result=await single(run)
    if(result.status!=='review') throw new InvalidRequest('调查未通过，请转人工')
    return transaction(db,()=>{
      if(!isDeepStrictEqual(authorized(db,token,task,id),start)) throw new VersionConflict()
      const study=execute(db,token,task,{id,confirm:true})
      const receipt={digest:detail(db,token,task).digest,route:'single',draft:result.draft,report:result.report,tokens:run.usage(),
        requests:run.calls.length,tools:run.tools}
      const write=db.prepare(`UPDATE risk_reports SET state='submitted',response=?
        WHERE task=? AND step=? AND state='running'`).run(JSON.stringify(receipt),task,id)
      if(write.changes!==1) throw new VersionConflict()
      return {...study,receipt}
    })
  } catch(error) {
    db.prepare("UPDATE risk_reports SET state='blocked' WHERE task=? AND step=? AND state='running'").run(task,id)
    throw error
  }
}

export function reportView(db:DatabaseSync,token:string,task:string) {
  return transaction(db,()=>{
    const current=detail(db,token,task)
    if(current.version!==5) return current
    const row=db.prepare(`SELECT response FROM risk_reports WHERE task=? AND state='submitted'`).get(task)
    if(!row) return current
    const receipt=JSON.parse(String(row.response))
    if(receipt.digest!==current.digest) throw new VersionConflict()
    return {...current,receipt}
  })
}
