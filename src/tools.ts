import { randomUUID } from 'node:crypto'
import { readTickets, type Ticket } from './report.ts'
import details from '../lessons/019/details.json' with {type:'json'}

export type Action =
  | { name:'listTickets', args:{project:string} }
  | { name:'getTicket', args:{project:string, id:string} }

export type Session = { user:string, project:string }
export const demoSession:Session = { user:'reader', project:'PAY' }
export const toolNames = ['listTickets','getTicket'] as const
export const definitions = toolNames.map(name => ({
  type:'function', function:{
    name, description:name === 'listTickets' ? '列出项目本周工单' : '按完整工单编号查详情',
    parameters:{ type:'object', additionalProperties:false,
      properties:name === 'listTickets' ? {project:{type:'string'}} : {project:{type:'string'},id:{type:'string'}},
      required:name === 'listTickets' ? ['project'] : ['project','id'] }
  }
}))
export const actionSchema = {oneOf:definitions.map(({function:f}) => ({
  type:'object',additionalProperties:false,required:['name','args'],
  properties:{name:{const:f.name},args:f.parameters}
}))}

function object(value:unknown): value is Record<string,unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
export function authorize(session:Session, input:unknown): Action | string {
  if (!object(input) || Object.keys(input).length !== 2 ||
      !Object.hasOwn(input,'name') || !Object.hasOwn(input,'args')) return '动作格式错误'
  const {name,args} = input
  if (name !== 'listTickets' && name !== 'getTicket') return '未知工具'
  if (!object(args) || typeof args.project !== 'string' || !Object.hasOwn(args,'project') ||
      Object.keys(args).length !== (name === 'listTickets' ? 1 : 2)) return '参数错误'
  const project = args.project
  if (session.user !== 'reader' || session.project !== 'PAY' || project !== session.project) return '无权查询'
  if (name === 'listTickets') return { name,args:{project} }
  if (!Object.hasOwn(args,'id') || typeof args.id !== 'string' || !/^PAY-[1-9][0-9]*$/.test(args.id)) return '非法编号'
  return {name,args:{project,id:args.id}}
}

export type Detail = Ticket & { note:string, source:string, version:number }
export function ticketStore(rows:Ticket[] = readTickets(new URL('../lessons/000/pay.json',import.meta.url))) {
  return {
    listTickets:() => rows.map(({id,status}) => ({id,status})),
    getTicket:(id:string):Detail | undefined => {
      const row = rows.find(t => t.id === id)
      const detail = details.find(d => d.id === id)
      if (row && !detail) throw Error('缺少详情记录')
      if (row && detail) return {...row,...detail}
    }
  }
}

export type ReadTool = (action:Action, signal?:AbortSignal) => Promise<Ticket[] | Detail | undefined>
export function localReader(store = ticketStore()):ReadTool {
  return async action => action.name === 'listTickets'
    ? store.listTickets() : store.getTicket(action.args.id)
}

export async function dispatch(session:Session, proposal:unknown, read:ReadTool,
  allowed:readonly Action['name'][] = toolNames) {
  const action = authorize(session,proposal)
  if (typeof action === 'string') return {status:'denied', reason:action} as const
  if (!allowed.includes(action.name)) return {status:'denied',reason:'工具不在允许范围'} as const
  const callId = randomUUID()
  try {
    const data = await read(action)
    if (!data || (Array.isArray(data) && !data.length)) return {callId,status:'empty',action} as const
    return {callId,status:'ok',action,data} as const
  } catch {
    return {callId,status:'fault',action,reason:'工单读取失败'} as const
  }
}
