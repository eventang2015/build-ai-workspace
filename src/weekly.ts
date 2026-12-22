import { DatabaseSync } from 'node:sqlite'
import { instant } from './terms.ts'
import type { Message } from './model.ts'

export type EventRow={
  row:number,project:string,event:string,task:string,state:string,kind:string,at:string,known:string
}
export type Period={project:string,start:string,end:string,asOf:string}
export const week:Period={
  project:'PAY',start:'2026-12-14T00:00:00+08:00',
  end:'2026-12-21T00:00:00+08:00',asOf:'2026-12-21T09:00:00+08:00'
}
export const definition='首次完成-v1'

export function range(period:Period) {
  const start=instant(period.start),end=instant(period.end),asOf=instant(period.asOf)
  const local=new Date(start+8*3600000)
  if(!/^[A-Z][A-Z0-9-]*$/.test(period.project) || local.getUTCDay()!==1 ||
     local.toISOString().slice(11)!=='00:00:00.000Z' || end-start!==7*86400000 || asOf<end)
    throw Error('需要有效项目和完整上海自然周，查询时点不得早于周末边界')
  return {start,end,asOf}
}

// 输入为这个项目的历史导出，保留每次投递。查询时先按系统知悉时点取可见行。
export function countWeek(rows:EventRow[],period:Period) {
  const {start,end,asOf}=range(period)
  const db=new DatabaseSync(':memory:')
  try {
    db.exec(`CREATE TABLE arrivals(
      row INTEGER PRIMARY KEY CHECK(row>0),project TEXT NOT NULL,event TEXT NOT NULL,
      task TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN ('完成','重开')),
      kind TEXT NOT NULL CHECK(kind IN ('正式','测试','作废')),
      at INTEGER NOT NULL,known INTEGER NOT NULL CHECK(known>=at)
    ) STRICT`)
    const add=db.prepare('INSERT INTO arrivals VALUES(?,?,?,?,?,?,?,?)')
    for(const r of rows) {
      if(r.project!==period.project || !Number.isSafeInteger(r.row) ||
         ![r.task,r.event].every(s=>typeof s==='string' && /^[A-Z][A-Z0-9-]*$/.test(s)))
        throw Error('项目或标识有误')
      add.run(r.row,r.project,r.event,r.task,r.state,r.kind,instant(r.at),instant(r.known))
    }
    const visible=db.prepare(`SELECT * FROM arrivals WHERE project=? AND known<=?
      ORDER BY at,known,row`).all(period.project,asOf) as unknown as
      (Omit<EventRow,'at'|'known'> & {at:number,known:number})[]
    if(!visible.length) throw Error('没有可核实的事件，需确认来源是否完整')
    const seen=new Map<string,string>()
    const first=new Map<string,string>()
    const detail=visible.map(r=>{
      const payload=JSON.stringify([r.task,r.state,r.kind,r.at])
      const prior=seen.get(r.event)
      if(prior!==undefined && prior!==payload) throw Error('同号事件内容冲突 '+r.event)
      seen.set(r.event,payload)
      const earlier=first.get(r.task)
      let reason:string
      if(prior!==undefined) reason='重复'
      else if(r.kind!=='正式') reason=r.kind
      else if(r.state!=='完成') reason='重开'
      else if(earlier) reason='已完成过'
      else {
        first.set(r.task,r.event)
        reason=r.at>=start && r.at<end?'计入':'窗外'
      }
      return {...r,reason,earlier}
    })
    const included=detail.filter(r=>r.reason==='计入')
    return {period:{...period},definition,detail,included,count:included.length}
  } finally {db.close()}
}
export type Tally=ReturnType<typeof countWeek>

export function weekMessages(t:Tally):Message[] {
  const evidence=t.included.map(r=>[r.task,r.event,new Date(r.at).toISOString()])
  return [
    {role:'system',content:'你在写周报。仅输出一句，严格按格式“本周首次完成N项。”把N换成给定总数的阿拉伯数字，不扩写。'},
    {role:'user',content:JSON.stringify({项目:t.period.project,口径:t.definition,总数:t.count,明细_任务_事件_UTC:evidence})}
  ]
}

export function deliverWeek(t:Tally,raw:string) {
  const text='本周首次完成'+t.count+'项。'
  const accepted=raw.trim()===text
  const {project,start,end,asOf}=t.period
  const report=project+' ['+start+', '+end+') 截至 '+asOf+' '+t.definition+'\n'+text+
    '\n依据 '+t.included.map(r=>r.task+'/'+r.event).join('、')
  return {accepted,report}
}
