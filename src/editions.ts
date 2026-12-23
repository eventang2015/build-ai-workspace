import { requireAccess } from './access.ts'
import { createHash } from 'node:crypto'
import type { Tally } from './weekly.ts'
import type { DatabaseSync } from 'node:sqlite'
import { readTask } from './tasks.ts'
import { member, MissingTask } from './team.ts'
import { businessFacts, transaction } from './snapshot.ts'
import { selected } from './selection.ts'
import { InvalidRequest, ReportDenied } from './errors.ts'

export function initEditions(db:DatabaseSync) {
  transaction(db,()=>{
    db.exec(`CREATE TABLE IF NOT EXISTS editions(
      task TEXT REFERENCES drafts(task),version INTEGER CHECK(version>0),
      payload TEXT NOT NULL CHECK(json_valid(payload)),digest TEXT NOT NULL,
      PRIMARY KEY(task,version)
    ) STRICT;
    CREATE TRIGGER IF NOT EXISTS edition_locked BEFORE UPDATE ON editions
      BEGIN SELECT RAISE(ABORT,'冻结稿只读'); END;
    CREATE TRIGGER IF NOT EXISTS edition_kept BEFORE DELETE ON editions
      BEGIN SELECT RAISE(ABORT,'冻结稿只读'); END;
    CREATE TRIGGER IF NOT EXISTS edition_unique BEFORE INSERT ON editions
      WHEN EXISTS(SELECT 1 FROM editions WHERE task=new.task AND version=new.version)
      BEGIN SELECT RAISE(ABORT,'冻结稿已存在'); END;`)
    if(!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='export_rights'").get()) {
      db.exec(`CREATE TABLE export_rights(project TEXT,user TEXT,PRIMARY KEY(project,user)) STRICT;
        INSERT INTO export_rights VALUES('PAY','林')`)
    }
  })
}

export type Reference={id:string,version:number,locator:string}
export type Fact={text:string,ref:Reference}
export type Section={key?:string,title:string,facts:Fact[],comment?:string}
export type Edition={
  task:string,draft:string,version:number,author:string,project:string,snapshot:string,
  sections:Section[],note:string
}

const digestOf=(s:string)=>createHash('sha256').update(s).digest('hex')

function statement(text:string,source:{id:string,version:number},locator:string):Fact {
  if(!text.trim() || /[\p{Cc}\p{Cs}\uFFFE\uFFFF]/u.test(text)) throw new InvalidRequest('正文必须是可打印的单行文字')
  return {text,ref:{id:source.id,version:source.version,locator}}
}

// 将引文编号分配给具体出处，正文里的序号和附录按同一顺序生成。
export function preview(item:Edition) {
  const refs=new Map<string,number>()
  if(item.snapshot==='C52') {
    // 保留原有引文编号。新增上期依据排在附录末尾。
    for(const section of item.sections) for(const {ref} of section.facts) {
      const key=ref.id+' v'+ref.version+' · '+ref.locator
      if(ref.id!=='PREV'&&!refs.has(key)) refs.set(key,refs.size+1)
    }
  }
  const blocks=item.sections.map(section=>({
    title:section.title,
    lines:section.facts.map(({text,ref})=>{
      const key=ref.id+' v'+ref.version+' · '+ref.locator
      if(!refs.has(key)) refs.set(key,refs.size+1)
      return text+' ['+refs.get(key)+']'
    }).concat(section.comment?['人工补充 · '+section.comment]:[])
  }))
  blocks.push({title:'来源说明',lines:[item.note]})
  return {
    title:item.project+' 周报 · v'+item.version,
    byline:item.author+'　|　证据 '+item.snapshot+'　|　私稿 '+item.draft.slice(0,8),
    blocks,references:[...refs].map(([key,n])=>'['+n+'] '+key)
  }
}

function comment(value:unknown) {
  if(typeof value!=='string' || value.length>80 || /[\p{Cc}\p{Cs}\uFFFE\uFFFF]/u.test(value))
    throw new InvalidRequest('批注限单行 80 个字符')
  return value.trim()
}

export function weeklyFacts(current:Tally,now:{id:string,version:number}) {
  const {start,end,asOf}=current.period
  return {
    summary:statement('本周首次完成'+current.count+'项。',now,
      current.definition+' ['+start.slice(0,10)+', '+end.slice(0,10)+') 截至 '+asOf),
    completed:statement('共'+current.count+'项，'+current.included.map(r=>r.task).join('、'),now,
      current.included.map(r=>r.task+'/'+r.event).join('、'))
  }
}

export function freezeReport(db:DatabaseSync,token:string,task:string,input:unknown) {
  return transaction(db,()=>{
    if(!input || typeof input!=='object' || Object.keys(input).some(k=>!['note','risk','plan'].includes(k)) ||
      !('note' in input) || typeof input.note!=='string') throw new InvalidRequest('说明或批注格式错误')
    const risk='risk' in input ? comment(input.risk) : ''
    const plan='plan' in input ? comment(input.plan) : ''
    const note=input.note.trim()
    if(!note || note.length>100 || /[\p{Cc}\p{Cs}\uFFFE\uFFFF]/u.test(note))
      throw new InvalidRequest('请填写 1 到 100 个字符的单行说明')
    const {draft,project}=readTask(db,token,task)
    if(!draft || !('citations' in draft) || !draft.citations?.length)
      throw new InvalidRequest('请先完成选材私稿')
    const scope=member(db,token,project)
    const {current,sources,id}=businessFacts(db,scope)
    const [now,ticket,event]=sources
    const docs=selected(db,scope,draft.citations.map(c=>c.id))
    if(draft.count!==current.count || draft.snapshot!==id || draft.taskId!==task ||
       draft.project!==project || typeof ticket.body!=='string' || typeof event.body!=='string' ||
       JSON.stringify(draft.sources)!==JSON.stringify([...sources,...docs].map(r=>r.id+'@'+r.version).sort()))
      throw new InvalidRequest('私稿与证据不一致')
    const lookup=db.prepare('SELECT text FROM chunks WHERE key=? AND id=? AND version=? AND page=?')
    const extracts=draft.citations.map(c=>{
      const row=lookup.get(c.key,c.id,c.version,c.page)
      if(!row || row.text!==c.text || !docs.some(d=>d.id===c.id && d.version===c.version && d.file===c.file))
        throw new InvalidRequest('引文与原文不符')
      return statement('所选资料原文「'+c.text+'」',c,c.file+' · 第 '+c.page+' 页 · '+c.key)
    })
    const facts=weeklyFacts(current,now)
    const sections=[
      {key:'summary',title:'摘要',facts:[facts.summary]},
      {key:'risk',title:'风险',...(risk?{comment:risk}:{}),facts:[statement(ticket.body,ticket,'工单记录'),
        statement(event.body+'延期原因未核实。',event,'联调记录')]},
      {key:'completed',title:'已完成',facts:[facts.completed]},
      {key:'plan',title:'下周计划',...(plan?{comment:plan}:{}),facts:[statement('建议跟进 PAY-103 的阻塞进展，具体排期待确认。',ticket,'工单记录'),...extracts]}
    ]
    const item:Edition={task,draft:draft.draftId,version:4,author:scope.user,project,snapshot:id,sections,note}
    const body=JSON.stringify(item)
    const previous=db.prepare('SELECT payload FROM editions WHERE task=? AND version=4').get(task)
    if(previous && previous.payload!==body) throw new InvalidRequest('已冻结，请打开原版本')
    if(!previous) insertEdition(db,item)
    return openEdition(db,token,task,4)
  })
}

export function insertEdition(db:DatabaseSync,item:Edition) {
  const body=JSON.stringify(item)
  db.prepare('INSERT INTO editions VALUES(?,?,?,?)').run(item.task,item.version,body,digestOf(body))
}

export function openEdition(db:DatabaseSync,token:string,task:string,version:number,download=false) {
  return transaction(db,()=>{
    const {draft,project}=readTask(db,token,task)
    const {user}=member(db,token,project)
    const allowed=!!db.prepare('SELECT 1 FROM export_rights WHERE project=? AND user=?').get(project,user)
    if(download && !allowed) throw new ReportDenied('没有导出权限')
    const row=db.prepare('SELECT payload,digest FROM editions WHERE task=? AND version=?').get(task,version)
    if(!row || !draft) throw new MissingTask()
    requireAccess(db,user,task,version,download?'export':'read')
    const payload=String(row.payload)
    const digest=digestOf(payload)
    if(digest!==row.digest) throw Error('冻结内容损坏')
    const item=JSON.parse(payload) as Edition
    if(item.author!==user || item.project!==project || item.task!==task ||
      item.version!==version || item.draft!==draft.draftId) throw Error('版本绑定错误')
    const authorized=db.prepare(`SELECT 1 FROM evidence_access WHERE user=? AND project=?
      AND source=? AND version=? AND allowed=1`)
    for(const section of item.sections) for(const {ref} of section.facts)
      if(!authorized.get(user,project,ref.id,ref.version)) throw new ReportDenied('版本引用已失权')
    return {item,digest,allowed,view:preview(item)}
  })
}
