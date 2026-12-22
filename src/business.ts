import { createServer } from 'node:http'
import { once } from 'node:events'
import { authorize, demoSession, localReader, ticketStore, type ReadTool, type Action, type Detail } from './tools.ts'
import type { Ticket } from './report.ts'

function ticket(value:unknown): value is Ticket {
  if (!value || typeof value !== 'object') return false
  const row = value as Partial<Ticket>
  return typeof row.id === 'string' && /^PAY-[1-9][0-9]*$/.test(row.id) &&
    (row.status === '已完成' || row.status === '阻塞')
}

export function decode(action:Action,body:unknown) {
  if (!body || typeof body !== 'object' || !('data' in body)) throw Error('工单响应缺少 data')
  const data = body.data
  if (action.name === 'listTickets') {
    if (!Array.isArray(data) || !data.every(ticket) || new Set(data.map(t => t.id)).size !== data.length) {
      throw Error('工单列表错误')
    }
    return data.map(({id,status}) => ({id,status}))
  }
  if (data === null) return undefined
  if (!ticket(data) || data.id !== action.args.id) throw Error('详情编号或状态错误')
  const {id,status,note,version,source} = data as Detail
  if (typeof note !== 'string' || !Number.isSafeInteger(version) || version < 1 ||
      typeof source !== 'string' || !source) throw Error('详情缺少备注、来源或版本')
  return {id,status,note,version,source}
}

export async function serveTickets(store = ticketStore()) {
  return serveReader(localReader(store))
}

export async function serveReader(read:ReadTool) {
  const paths:string[] = []
  const server = createServer(async (req,res) => {
    function reply(code:number,body:object) {
      res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'})
      res.end(JSON.stringify(body))
    }
    const match = /^\/projects\/([A-Z]+)\/tickets(?:\/([^/]+))?$/.exec(req.url ?? '')
    if (req.method !== 'GET' || !match) return reply(404,{error:'未知路径'})
    const [,project,id] = match
    const action = authorize(demoSession,id ? {name:'getTicket',args:{project,id}}
      : {name:'listTickets',args:{project}})
    if (typeof action === 'string') return reply(403,{error:action})
    paths.push(req.url!)
    try {
      const data = await read(action)
      reply(200,{data:data ?? null})
    } catch { reply(500,{error:'工单读取失败'}) }
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('无法确定接口端口')
  const port = address.port
  return {port,paths,close:async () => {
    if (!server.listening) return
    const closed = once(server,'close')
    server.close()
    await closed
  }}
}

export function httpReader(port:number):ReadTool {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('端口无效')
  return async (action,signal) => {
    const checked = authorize(demoSession,action)
    if (typeof checked === 'string') throw Error(checked)
    const path = '/projects/PAY/tickets' + (checked.name === 'listTickets' ? '' : '/' + checked.args.id)
    const timeout = AbortSignal.timeout(3000)
    const res = await fetch('http://127.0.0.1:' + port + path,{
      redirect:'error',signal:signal ? AbortSignal.any([signal,timeout]) : timeout
    })
    if (!res.ok) throw Error('工单 HTTP ' + res.status)
    return decode(checked,await res.json())
  }
}
