import { step } from './steps.ts'
import { readTickets } from './report.ts'
import { dispatch, demoSession, ticketStore } from './tools.ts'
import { serveTickets } from './business.ts'
import { connectTickets } from './mcp.ts'
import { assist } from './skills.ts'
import type { Generate } from './loop.ts'

type Task = {kind:'list'|'detail'|'draft',sample:'pay'|'clear',id?:string,disconnect?:boolean}
export function parseTask(value:unknown):Task {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('请求格式错误')
  const {kind,sample,id,disconnect} = value as Partial<Task>
  if (!kind || !['list','detail','draft'].includes(kind) || (sample !== 'pay' && sample !== 'clear') ||
      (disconnect !== undefined && typeof disconnect !== 'boolean')) throw Error('请选择已知样本与操作')
  if (Object.keys(value).some(key => !['kind','sample','disconnect','id'].includes(key))) throw Error('请求包含额外参数')
  if (kind === 'detail' ? typeof id !== 'string' || !/^PAY-[1-9][0-9]*$/.test(id) : id !== undefined) {
    throw Error('请使用 PAY 工单编号')
  }
  return {kind,sample,id,disconnect}
}

export async function runTask(task:Task,ask?:Generate) {
  const file = task.sample === 'pay' ? 'lessons/000/pay.json' : 'lessons/020/clear.json'
  const api = await serveTickets(ticketStore(readTickets(file)))
  try {
    const client = await connectTickets(api.port)
    try {
      if (task.disconnect) await client.close()
      if (task.kind === 'draft') {
        const result = await assist('本周周报',(action,signal)=>
          step(action.name==='listTickets'?'list':'detail',()=>client.read(action,signal)),client.functions.map(f => f.function.name),
          {mode:'fixed',ask})
        if (result.markdown) return {markdown:result.markdown}
        if (result.stop !== 'fault') throw Error('未生成私稿，' + result.stop)
      } else {
        const action = task.kind === 'list' ? {name:'listTickets',args:{project:'PAY'}}
          : {name:'getTicket',args:{project:'PAY',id:task.id}}
        const result = await dispatch(demoSession,action,client.read)
        if (result.status === 'ok') return {data:result.data}
        if (result.status === 'empty') throw Error('本批次没有这张工单')
        if (result.status === 'denied') throw Error('拒绝查询')
      }
      throw Error('MCP 工单读取失败，请检查工具连接')
    } finally { await client.close() }
  } finally { await api.close() }
}
