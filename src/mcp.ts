import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { definitions, type ReadTool } from './tools.ts'
import { decode } from './business.ts'

export function approved(tools:unknown[]) {
  return definitions.filter(({function:f}) => tools.some(tool =>
    isDeepStrictEqual(tool,{name:f.name,description:f.description,inputSchema:f.parameters})))
}

export async function connectTickets(port:number) {
  const child = spawn(process.execPath,[fileURLToPath(new URL('./stdio.ts',import.meta.url)),String(port)],
    {stdio:['pipe','pipe','inherit'],windowsHide:true})
  let serial = 0
  let stopped = false
  const wire:object[] = []
  const pending = new Map<number,{resolve:(value:any)=>void,reject:(error:Error)=>void}>()
  function disconnect() {
    stopped = true
    for (const p of pending.values()) p.reject(Error('MCP 连接已关闭'))
    pending.clear()
  }
  const exited = new Promise<void>(resolve => child.once('close',() => { disconnect(); resolve() }))
  child.on('error',disconnect)
  child.stdin.on('error',disconnect)
  const lines = createInterface({input:child.stdout})
  lines.on('line',line => {
    let msg
    try { msg = JSON.parse(line) } catch {
      disconnect()
      return
    }
    if (msg?.jsonrpc !== '2.0') return disconnect()
    const p = pending.get(msg.id)
    if (!p) return
    wire.push(msg)
    if (msg.error) p.reject(Error('MCP ' + msg.error.code + ' ' + msg.error.message))
    else p.resolve(msg.result)
  })
  function send(body:object) {
    if (stopped) throw Error('MCP 连接已关闭')
    const payload = {jsonrpc:'2.0',...body}
    wire.push(payload)
    child.stdin.write(JSON.stringify(payload) + '\n')
  }
  async function request(method:string,params:object,signal?:AbortSignal) {
    const id = ++serial
    const timeout = AbortSignal.timeout(5000)
    const stop = signal ? AbortSignal.any([timeout,signal]) : timeout
    stop.throwIfAborted()
    const cancel = () => pending.get(id)?.reject(Error('MCP 调用已取消或超时'))
    try {
      return await new Promise<any>((resolve,reject) => {
        pending.set(id,{resolve,reject})
        stop.addEventListener('abort',cancel,{once:true})
        send({method,params,id})
      })
    } finally {
      pending.delete(id)
      stop.removeEventListener('abort',cancel)
    }
  }
  async function close() {
    disconnect()
    child.stdin.end()
    const timer = setTimeout(() => child.kill(),1500)
    try { await exited } finally { clearTimeout(timer) }
  }
  try {
    const protocolVersion = '2025-06-18'
    const info = await request('initialize',{protocolVersion,capabilities:{},clientInfo:{name:'pay',version:'1.0.0'}})
    if (info?.protocolVersion !== protocolVersion || !info.capabilities?.tools) throw Error('MCP 版本或能力不匹配')
    send({method:'notifications/initialized'})
    const {tools} = await request('tools/list',{})
    const functions = approved(tools)
    const read:ReadTool = async (action,signal) => {
      if (!functions.some(f => f.function.name === action.name)) throw Error('未批准的工具')
      const result = await request('tools/call',{name:action.name,arguments:action.args},signal)
      const part = result?.content?.[0]
      if (part?.type !== 'text') throw Error('MCP 返回格式错误')
      if (result.isError) throw Error(part.text)
      return decode(action,JSON.parse(part.text))
    }
    return {functions,wire,read,close}
  } catch (error) {
    await close()
    throw error
  }
}
