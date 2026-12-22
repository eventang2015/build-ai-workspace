import { Harness, Stopped, type Policy } from './harness.ts'
import { count, type Ticket } from './report.ts'
import { complete, type Message } from './model.ts'
import { actionSchema, type Detail, type ReadTool } from './tools.ts'

export type Generate = (messages:Message[], schema:object, signal?:AbortSignal) => Promise<string>
export const generate:Generate = async (messages,schema,signal) =>
  (await complete(messages,{schema,maxTokens:128,signal})).content

export const menu = {oneOf:[...actionSchema.oneOf, {
  type:'object',additionalProperties:false,required:['name','args'],
  properties:{name:{const:'finish'},args:{type:'object',properties:{},additionalProperties:false}}
}]}
export const totals = {type:'object',additionalProperties:false,required:['done','blocked'],
  properties:{done:{type:'integer',minimum:0},blocked:{type:'array',items:{type:'string'}}}}
export type State = { rows?:Ticket[], details:Detail[] }
export function pending(state:State) {
  return state.rows && count(state.rows).blocked.filter(id => !state.details.some(t => t.id === id))
}

function fixed(state:State) {
  if (!state.rows) return {name:'listTickets',args:{project:'PAY'}}
  const id = pending(state)?.[0]
  return id ? {name:'getTicket',args:{project:'PAY',id}} : {name:'finish',args:{}}
}

export function question(state:State):Message[] {
  const remaining = pending(state)
  const content = state.rows
    ? JSON.stringify({已查询列表:state.rows,已查详情:state.details,待查阻塞编号:remaining}) +
      (remaining?.length ? '。还有阻塞工单需要查详情。' : '。待查数为零，证据已齐，请结束查询。')
    : '请列出 PAY 项目本周工单。尚未获取列表，不能结束。'
  return [
    {role:'system',content:'为 PAY 周报选择下一步。没有列表时用 listTickets，参数 project 为 PAY。有待查阻塞编号时用 getTicket，参数 project 为 PAY，id 为待查编号。已有列表且待查为空时用 finish，参数为空对象。禁止重复。'},
    {role:'user',content}
  ]
}

export function draftFrom(state:State, raw:string) {
  if (!state.rows || pending(state)?.length) return
  const expected = count(state.rows)
  let value
  try { value = JSON.parse(raw) } catch { return }
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 2 ||
      value.done !== expected.done || !Array.isArray(value.blocked) ||
      JSON.stringify(value.blocked.toSorted()) !== JSON.stringify(expected.blocked.toSorted())) return
  const sources = state.details.map(t => `- ${t.id} · ${t.note} [${t.source} v${t.version}]`)
  return ['# PAY 周报（私稿）','完成数：' + expected.done,
    '阻塞编号：' + (expected.blocked.join('、') || '无'),...sources].join('\n')
}

export function observe(state:State,result:Awaited<ReturnType<Harness['execute']>>) {
  if (result.status !== 'ok') return result.status
  if (result.action.name === 'listTickets' && Array.isArray(result.data)) {
    if (state.rows && JSON.stringify(result.data) !== JSON.stringify(state.rows)) return '列表已变化'
    state.rows = result.data
  } else if (result.action.name === 'getTicket' && !Array.isArray(result.data) &&
      result.data.id === result.action.args.id && result.data.status === '阻塞') {
    state.details.push(result.data)
  } else return '工具返回不匹配'
}

export function reportRequest(rows:Ticket[]):Message[] {
  return [{role:'user',content:'把已核周报事实原样输出为 JSON。' + JSON.stringify(count(rows))}]
}

export function validFinish(action:Record<string,unknown>) {
  return Object.keys(action).length === 2 && !!action.args && !Array.isArray(action.args) &&
    typeof action.args === 'object' && Object.keys(action.args).length === 0
}

export async function weekly(mode:'fixed'|'agent', read:ReadTool, ask:Generate = generate, policy:Policy = {}) {
  const guard = new Harness(policy)
  const state:State = {details:[]}
  const trace:object[] = []
  let calls = 0
  const end = (stop:string,markdown?:string) => ({mode,stop,trace,calls,markdown,events:guard.events})
  try {
    while (true) {
      const round = guard.next()
      const messages = question(state)
      if (mode === 'agent') calls++
      const raw = mode === 'agent' ? await guard.run(signal => ask(messages,menu,signal)) : JSON.stringify(fixed(state))
      const decision = {round,raw,messages:mode === 'agent' ? messages : undefined}
      let action
      try { action = JSON.parse(raw) } catch {
        trace.push(decision)
        return end('动作无法解析')
      }
      if (action?.name === 'finish') {
        trace.push(decision)
        if (!validFinish(action)) return end('停止参数错误')
        if (!state.rows || pending(state)?.length) return end('证据不足')
        const request = reportRequest(state.rows)
        calls++
        const answer = await guard.run(signal => ask(request,totals,signal))
        trace.push({round,request,answer})
        const markdown = draftFrom(state,answer)
        return markdown ? end('完成',markdown) : end('周报事实错误')
      }
      if (action?.name === 'getTicket' && !pending(state)?.includes(action.args?.id)) {
        trace.push(decision)
        return end('多余详情请求')
      }
      const result = await guard.execute(action,read)
      trace.push({...decision,result})
      const problem = observe(state,result)
      if (problem) return end(problem)
    }
  } catch (error) {
    if (error instanceof Stopped) return end(error.message)
    throw error
  } finally {
    guard.close()
  }
}
