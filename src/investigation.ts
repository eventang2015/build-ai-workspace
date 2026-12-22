import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { Engine } from './application.ts'
import { transaction } from './snapshot.ts'
import { member } from './team.ts'
import { openEdition,type Fact } from './editions.ts'
import { InvalidRequest,ReportDenied } from './errors.ts'
import { VersionConflict } from './wording.ts'
import { advance,status } from './workflow.ts'
import { currentVersion } from './approval.ts'
import { limits,proposeStep,type Budget,type Tool } from './investigation-plan.ts'

type Step=Awaited<ReturnType<typeof proposeStep>>&{id:string,revision:number,read?:Fact}
type Study={task:string,version:number,digest:string,budget:Budget,steps:Step[],
  phase:'planning'|'proposed'|'partial'|'submitted'|'stopped',spent:number,queries:number}

export function initStudies(db:DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS studies(
    task TEXT PRIMARY KEY REFERENCES tasks_weekly(id),body TEXT NOT NULL CHECK(json_valid(body))
  ) STRICT`)
}

function save(db:DatabaseSync,value:Study) {
  db.prepare('INSERT INTO studies VALUES(?,?) ON CONFLICT(task) DO UPDATE SET body=excluded.body')
    .run(value.task,JSON.stringify(value))
  return value
}

function grant(db:DatabaseSync,user:string,source:string) {
  const row=db.prepare(`SELECT revision FROM evidence_access
    WHERE user=? AND project='PAY' AND source=? AND version=1 AND allowed=1`).get(user,source)
  if(!row) throw new ReportDenied()
  return Number(row.revision)
}

function inspect(db:DatabaseSync,token:string,task:string) {
  const {user}=member(db,token,'PAY')
  const flow=status(db,task)
  if(!flow || flow.stage!=='returned' || flow.version!==4 || currentVersion(db,task)!==4) throw new VersionConflict()
  const {item,digest}=openEdition(db,token,task,4)
  if(item.author!==user) throw new ReportDenied()
  if(item.snapshot!=='C51'||flow.digest!==digest) throw new VersionConflict()
  const row=db.prepare('SELECT body FROM studies WHERE task=?').get(task)
  const study=row?JSON.parse(String(row.body)) as Study:null
  if(study) {
    if(study.digest!==digest || study.task!==task || study.version!==4) throw new VersionConflict()
    for(const s of study.steps) if(grant(db,user,s.source)!==s.revision) throw new ReportDenied()
  }
  return {user,digest,study}
}

export function inquiry(db:DatabaseSync,token:string,task:string) {
  return transaction(db,()=>inspect(db,token,task).study)
}

// 把一次提议先登记为进行中，避免两个窗口同时花掉同一份预算。
export async function plan(db:DatabaseSync,token:string,task:string,input:unknown,engine:Engine,
  measure?:Parameters<typeof proposeStep>[4]) {
  const run=transaction(db,()=>{
    const {digest,study}=inspect(db,token,task)
    if(!input || typeof input!=='object'||Object.keys(input).sort().join()!=='digest,queries,tokens,version'||
       !('version' in input)||input.version!==4||!('digest' in input)||input.digest!==digest)
      throw new InvalidRequest('请按当前任务和版本申请')
    const budget=limits(input)
    if(study && (study.phase!=='partial'||study.budget.tokens!==budget.tokens||study.budget.queries!==budget.queries))
      throw new InvalidRequest('已有提议或预算已改变，请读取进度')
    return save(db,{task,version:4,digest,budget,phase:'planning',
      spent:study?.spent??0,queries:study?.queries??0,steps:study?.steps??[]})
  })
  try {
    const next=await proposeStep(engine,run.budget,run.spent,run.steps[0]?.read?.text,measure)
    return transaction(db,()=>{
      const {user,study}=inspect(db,token,task)
      if(study?.phase!=='planning'||study.spent!==run.spent) throw new VersionConflict()
      const revision=grant(db,user,next.source)
      study.steps.push({...next,id:randomUUID(),revision})
      study.spent+=next.input+next.output
      study.phase='proposed'
      return save(db,study)
    })
  } catch(error) {
    // 无法证明请求未计费时不自动重发，保留已经核对过的步骤。
    db.prepare(`UPDATE studies SET body=json_set(body,'$.phase','stopped')
      WHERE task=? AND json_extract(body,'$.phase')='planning'`).run(task)
    throw error
  }
}

function ticket(db:DatabaseSync,user:string):Fact {
  const row=db.prepare(`SELECT json_extract(j.value,'$.body') AS text
    FROM evidence_snapshot s,json_each(s.payload) j
    WHERE s.project='PAY' AND s.id='C51' AND s.owner=?
      AND json_extract(j.value,'$.id')='D' AND json_extract(j.value,'$.version')=1`).get(user)
  if(row?.text!=='PAY-103 阻塞 脱敏回调样本已延期。') throw new InvalidRequest('请核对工单原文')
  return {text:row.text,ref:{id:'D',version:1,locator:'工单记录'}}
}

// 调查动作只有这两个。在执行边界记录尝试次数，便于区分查询与模型提议。
export function execute(db:DatabaseSync,token:string,task:string,body:unknown,
  attempted?:(tool:Tool)=>void) {
  return transaction(db,()=>{
    const {study,user,digest}=inspect(db,token,task)
    const next=study?.steps.at(-1)
    if(!study||study.phase!=='proposed'||!next||next.read||!body||typeof body!=='object'||
       Object.keys(body).sort().join()!=='confirm,id'||!('id' in body)||body.id!==next.id||
       !('confirm' in body)||body.confirm!==true)
      throw new InvalidRequest('请明确批准本次计划')
    if(study.queries>=study.budget.queries||study.spent>study.budget.tokens)
      throw new InvalidRequest('预算不足')
    if(next.tool==='ticket'&&study.queries===0) {
      attempted?.('ticket')
      next.read=ticket(db,user)
      study.phase='partial'
    } else if(next.tool==='minutes'&&study.queries===1&&study.steps[0].read?.ref.id==='D') {
      // supply 内部以作者身份读取一次 MIN，追加事实、出处和复审待办。
      attempted?.('minutes')
      const updated=advance(db,token,task,{action:'supply',id:next.id,document:'MIN',version:4,digest})
      const {item}=openEdition(db,token,task,updated.version)
      const facts=item.sections.find(s=>s.key==='risk')?.facts
      const minute=facts?.find(f=>f.ref.id==='MIN'&&f.ref.version===1)
      if(!minute||!facts?.some(f=>f.ref.id==='D'&&f.text===study.steps[0].read?.text))
        throw new InvalidRequest('调查记录与新版不符')
      next.read=minute
      study.phase='submitted'
    } else throw new InvalidRequest('计划顺序不符')
    study.queries++
    return save(db,study)
  })
}
