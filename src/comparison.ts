import { isDeepStrictEqual } from 'node:util'
import type { DatabaseSync } from 'node:sqlite'
import { extra } from '../lessons/044/sample.ts'
import { permission,compare,transaction,businessFacts } from './snapshot.ts'
import { insertEdition,openEdition,weeklyFacts } from './editions.ts'
import { VersionConflict,differences,latest } from './wording.ts'
import { consistent,comparisonFact } from './correction.ts'
import { effective,recipients } from './approval.ts'
import { member } from './team.ts'
import { InvalidRequest,ReportDenied } from './errors.ts'
import { status,findMinute } from './workflow.ts'
import { single } from './single-route.ts'
import { runContext } from './inquiry-run.ts'
import type { Engine } from './application.ts'
import { withdrawLink } from './outbox.ts'

export function initComparison(db:DatabaseSync) {
  transaction(db,()=>{
    if(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='comparison_requests'").get()) return
    db.exec(`CREATE TABLE comparison_requests(
      task TEXT PRIMARY KEY REFERENCES drafts(task),base TEXT NOT NULL,
      stage TEXT NOT NULL CHECK(stage IN ('requested','loaded','saved'))
    ) STRICT;`)
    // 教学资料的初始授权与补入动作分开。不修改已存在的任何 PREV 策略。
    if(!db.prepare("SELECT 1 FROM evidence_access WHERE source='PREV'").get()) {
      for(const user of ['林',...recipients])
        permission(db,{user,project:'PAY'},'PREV',1,true)
    }
  })
}

function original(db:DatabaseSync,token:string,task:string,digest:string) {
  const before=latest(db,token,task)
  if(before.digest!==digest||before.item.version!==4||before.item.snapshot!=='C51'||
    !before.item.sections.some(s=>s.facts.some(f=>f.ref.id==='MIN'))||
    !consistent(db,before.item)||status(db,task)||
    db.prepare('SELECT id FROM deliveries WHERE task=?').get(task)||
    db.prepare("SELECT 1 FROM evidence_snapshot WHERE owner=? AND project='PAY' AND id='C51-R1'").get(before.item.author))
    throw new VersionConflict()
  return before
}

export async function investigate(db:DatabaseSync,token:string,task:string,base:string,engine:Engine) {
  function context() {
    return transaction(db,()=>{
      const before=original(db,token,task,base)
      const scope=member(db,token,before.item.project)
      const {sources,current,live}=businessFacts(db,scope)
      const [now,ticket,event]=sources
      if(typeof ticket.body!=='string'||typeof event.body!=='string') throw new InvalidRequest('缺少风险依据')
      const minute=findMinute(db,token,'MIN')
      const grant=db.prepare("SELECT revision FROM evidence_access WHERE project='PAY' AND user=? AND source='MIN' AND version=1 AND allowed=1").get(scope.user)
      if(!grant) throw new ReportDenied()
      const risk={period:current.period,facts:[
        {text:ticket.body,ref:{id:ticket.id,version:ticket.version,locator:'工单记录'}},minute,
        {text:event.body,ref:{id:event.id,version:event.version,locator:'联调记录'}}]}
      const numbers={period:current.period,count:current.count,source:weeklyFacts(current,now).summary}
      return {packet:{risk,numbers},live,revision:grant.revision}
    })
  }
  const before=context()
  const check=()=>{if(!isDeepStrictEqual(before,context())) throw new VersionConflict()}
  const invoke=engine.route?.(task,'investigation',check)??engine.invoke
  const run=runContext(before.packet,{mode:engine.mode,invoke},undefined,check)
  const result=await single(run)
  check()
  if(result.status!=='review') throw new InvalidRequest('风险核对未通过，请人工核实')
  return {task,digest:base,tools:run.tools,report:result.report,draft:result.draft}
}

function current(db:DatabaseSync,task:string) {
  return db.prepare('SELECT base,stage FROM comparison_requests WHERE task=?').get(task)
}
export function comparison(db:DatabaseSync,token:string,task:string,input:unknown) {
  return transaction(db,()=>{
    if(!input||typeof input!=='object'||Object.keys(input).sort().join()!=='action,base'||
       !('base' in input)||typeof input.base!=='string'||!('action' in input)||
       typeof input.action!=='string'||!['inspect','request','load','save'].includes(input.action))
      throw new InvalidRequest('请核对基准与动作')
    const {base,action}=input
    const before=original(db,token,task,base)
    if(!effective(db,before.item,base)) throw new ReportDenied()
    const scope=member(db,token,before.item.project)
    const prior=current(db,task)
    if(prior&&prior.base!==base) throw new VersionConflict()
    if(action==='request') {
      if(prior) throw new VersionConflict()
      db.prepare("INSERT INTO comparison_requests VALUES(?,?,'requested')").run(task,base)
    }
    const canRead=()=>db.prepare("SELECT 1 FROM evidence_access WHERE project=? AND user=? AND source='PREV' AND version=1 AND allowed=1")
      .get(scope.project,scope.user)
    if(action==='load') {
      if(prior?.stage!=='requested') throw new VersionConflict()
      if(!canRead()) throw new ReportDenied()
      if(!db.prepare("SELECT 1 FROM evidence_snapshot WHERE project=? AND owner=? AND id='C52'")
        .get(scope.project,scope.user)) compare(db,scope,extra)
      db.prepare("UPDATE comparison_requests SET stage='loaded' WHERE task=?").run(task)
    }
    const stage=current(db,task)?.stage??'missing'
    if(stage!=='loaded') {
      if(action==='save') throw new InvalidRequest('上期依据尚未补齐')
      return {stage,comparison:null}
    }
    if(!canRead()) throw new ReportDenied()
    const addition=comparisonFact(db,before.item)
    if(action!=='save') return {stage,comparison:addition.text}
    const next=structuredClone(before.item)
    next.version=5
    next.snapshot='C52'
    if(next.sections[2]?.key!=='completed') throw new InvalidRequest('第三段不符')
    next.sections[2].facts.push(addition)
    if(!isDeepStrictEqual(differences(before.item,next),['completed'])||!consistent(db,next))
      throw new InvalidRequest('超出局部修订范围')
    insertEdition(db,next)
    db.prepare("UPDATE comparison_requests SET stage='saved' WHERE task=?").run(task)
    return {stage:'saved',saved:openEdition(db,token,task,5)}
  })
}

export function retract(db:DatabaseSync,token:string,id:string,body:unknown) {
  return transaction(db,()=>{
    const row=db.prepare('SELECT task,digest FROM deliveries WHERE id=? AND version=5').get(id)
    if(!row||!body||typeof body!=='object'||Object.keys(body).sort().join()!=='confirm,digest'||
      !('confirm' in body)||body.confirm!==true||!('digest' in body)||body.digest!==row.digest)
      throw new ReportDenied()
    if(!db.prepare("SELECT 1 FROM editions WHERE task=? AND version=5 AND json_extract(payload,'$.snapshot')='C52'").get(row.task)) throw new ReportDenied()
    return {event:withdrawLink(db,token,id)}
  })
}
