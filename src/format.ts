import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { checkScope, resolveOrder, type Subject } from './preferences.ts'
import { complete, type Message } from './model.ts'

export type Detail = '摘要'|'明细'
type Intent = {term:'本次'|'长期'|'遗忘'|'不明',value:Detail|'无'}
const terms = ['本次','长期','遗忘','不明']
const kinds = ['摘要','明细','无']
const schema = {type:'object',additionalProperties:false,required:['term','value'],
  properties:{term:{type:'string',enum:terms},value:{type:'string',enum:kinds}}}

export function formatState(db:DatabaseSync,scope:Subject) {
  checkScope(scope)
  const row = db.prepare('SELECT id,detail FROM report_detail WHERE user=? AND project=?')
    .get(scope.user,scope.project) as {id:string,detail:Detail}|undefined
  return {order:resolveOrder(db,scope),id:row?.id,detail:row?.detail}
}

// 对这组短指令做保守核对。自由叙述、否定和多意图留给用户澄清。
export function guard(input:string,raw:string):Intent|undefined {
  let item
  try {item=JSON.parse(raw)} catch {return}
  if (!item || Object.keys(item).sort().join()!=='term,value' ||
      !terms.includes(item.term) || !kinds.includes(item.value)) return
  const text=input.trim().replace(/[。！]$/u,'')
  if (/^(请)?忘记(我的)?格式要求$/.test(text)) {
    if (item.term==='遗忘' && item.value==='无') return item
    return
  }
  const match=/^(本次|这次|以后|今后)(请)?(只写|保留|写|用|要)?(摘要|简短|明细|详细)(一点|些)?$/.exec(text)
  if (!match) return
  const term = ['本次','这次'].includes(match[1])?'本次':'长期'
  const value = ['摘要','简短'].includes(match[4])?'摘要':'明细'
  if (item.term===term && item.value===value) return item
}

export async function propose(input:string) {
  if (!input.trim() || input.length>80) throw Error('请用一句简短的格式要求')
  const messages:Message[]=[
    {role:'system',content:'按用户原话分类，输出 JSON。第一步，出现“忘记”时直接选 term=遗忘，value=无。第二步，出现本次或这次选本次，出现以后或今后选长期，简短指摘要，详细指明细。都不符合才填不明和无。'},
    {role:'user',content:'这次用摘要'},
    {role:'assistant',content:'{"term":"本次","value":"摘要"}'},
    {role:'user',content:'今后写详细些'},
    {role:'assistant',content:'{"term":"长期","value":"明细"}'},
    {role:'user',content:'请忘记我的格式要求'},
    {role:'assistant',content:'{"term":"遗忘","value":"无"}'},
    {role:'user',content:'忘记周报样式'},
    {role:'assistant',content:'{"term":"遗忘","value":"无"}'},
    {role:'user',content:'本次要明细'},
    {role:'assistant',content:'{"term":"本次","value":"明细"}'},
    {role:'user',content:'这次请保留明细'},
    {role:'assistant',content:'{"term":"本次","value":"明细"}'},
    {role:'user',content:input}
  ]
  const start=performance.now()
  const answer=await complete(messages,{schema,maxTokens:64})
  const ms=Math.round(performance.now()-start)
  const intent=answer.finish==='stop'?guard(input,answer.content):undefined
  return {messages,...answer,ms,intent}
}

type Current = ReturnType<typeof formatState>
export function formatSession(db:DatabaseSync,subject:Subject) {
  const scope={...subject}
  checkScope(scope)
  let pending:{before:Current,intent:Intent}|undefined
  let once:Detail|undefined
  function view() {
    const state=formatState(db,scope)
    return {order:state.order,stored:state.detail??'无',effective:once??state.detail??'明细',
      temporary:!!once,candidate:pending?.intent}
  }
  function offer(input:string,raw:string) {
    pending=undefined
    const intent=guard(input,raw)
    if (!intent) return '需要澄清，未生成可确认项'
    const before=formatState(db,scope)
    pending={before,intent}
    if (intent.term==='遗忘') return '将清除本项目的段落顺序与详略，等待确认'
    if (intent.term==='本次') return '仅下一份周报使用，等待确认'
    return before.detail && before.detail!==intent.value?'与长期偏好冲突，等待确认':'长期保存，等待确认'
  }
  function decide(accept:boolean) {
    const change=pending
    pending=undefined
    if (!change) throw Error('没有待确认项')
    if (!accept) return '已拒绝'
    const {before,intent}=change
    if (intent.term==='本次' && intent.value!=='无') {
      once=intent.value
      return '仅本次'
    }
    db.exec('BEGIN IMMEDIATE')
    try {
      const current=formatState(db,scope)
      if (current.id!==before.id || current.order.from!==before.order.from ||
          current.order.first!==before.order.first) throw Error('偏好已变化，请重新核对')
      if (intent.term==='遗忘') {
        db.prepare('DELETE FROM report_detail WHERE user=? AND project=?').run(scope.user,scope.project)
        db.prepare('DELETE FROM report_order WHERE user=? AND project=?').run(scope.user,scope.project)
      } else if (intent.term==='长期' && intent.value!=='无') {
        db.prepare(`INSERT INTO report_detail(user,project,id,detail) VALUES(?,?,?,?)
          ON CONFLICT(user,project) DO UPDATE SET id=excluded.id,detail=excluded.detail`)
          .run(scope.user,scope.project,randomUUID(),intent.value)
      } else throw Error('不支持的变更')
      db.exec('COMMIT')
      if (intent.term==='遗忘') once=undefined
      return intent.term==='遗忘'?'已遗忘':'已保存'
    } catch(e) { db.exec('ROLLBACK'); throw e }
  }
  function take() {
    if (pending) throw Error('请先确认或拒绝')
    const selected=view().effective
    once=undefined
    return selected
  }
  function requestForget() {
    pending={before:formatState(db,scope),intent:{term:'遗忘',value:'无'}}
  }
  return {view,offer,decide,take,requestForget}
}

export function summarize(markdown:string) {
  const [title,...lines]=markdown.split('\n')
  const total=lines.find(line=>line.startsWith('完成数：'))
  const blocked=lines.find(line=>line.startsWith('阻塞编号：'))
  const detail=lines.find(line=>line.startsWith('- PAY-103 · '))
  const sample=lines.find(line=>line.startsWith('交样责任：'))
  const key=lines.find(line=>line.startsWith('[M1] '))?.split(' ')[1]
  const location=lines.find(line=>line.startsWith('出处：'))
  const evidence=detail?.match(/\[[A-Z]+ v\d+\]$/)?.[0]
  if (!total || blocked!=='阻塞编号：PAY-103' || !sample || !evidence ||
      (sample.includes('[M1]') ? !(key && location) : !!key || !!location)) throw Error('摘要需要完整的 PAY-103 依据')
  const risk=blocked+' '+evidence+' · '+sample
  const summary=lines[0]===total?[total,risk]:[risk,total]
  return [title,summary.join(' · '),...(key?['[M1] '+key+' '+location]:[])].join('\n')
}
