import { createInterface } from 'node:readline'
import { authorize, definitions, demoSession } from './tools.ts'
import { httpReader } from './business.ts'

const read = httpReader(Number(process.argv[2]))
const version = '2025-06-18'
const input = createInterface({input:process.stdin,crlfDelay:Infinity})
let phase:'new'|'starting'|'ready' = 'new'
for await (const line of input) {
  const send = (id:unknown,body:object) => process.stdout.write(JSON.stringify({jsonrpc:'2.0',id,...body}) + '\n')
  let message
  try { message = JSON.parse(line) } catch {
    send(null,{error:{code:-32700,message:'JSON 无法解析'}})
    continue
  }
  const {id,method,params} = message ?? {}
  const fail = (code:number,message:string) => send(id ?? null,{error:{code,message}})
  if (message?.jsonrpc !== '2.0' || typeof method !== 'string') {
    fail(-32600,'请求格式错误')
    continue
  }
  if (id === undefined) {
    if (method === 'notifications/initialized' && phase === 'starting') phase = 'ready'
    continue
  }
  if (method === 'initialize' && phase === 'new') {
    phase = 'starting'
    send(id,{result:{protocolVersion:version,capabilities:{tools:{}},serverInfo:{name:'pay-reader',version:'1.0.0'}}})
  } else if (method === 'ping') send(id,{result:{}})
  else if (phase !== 'ready') fail(-32600,'尚未初始化')
  else if (method === 'tools/list') {
    const tools = definitions.map(({function:f}) => ({name:f.name,description:f.description,inputSchema:f.parameters}))
    send(id,{result:{tools}})
  } else if (method === 'tools/call') {
    const action = authorize(demoSession,{name:params?.name,args:params?.arguments})
    if (typeof action === 'string') {
      fail(-32602,action)
      continue
    }
    try {
      const data = await read(action)
      send(id,{result:{content:[{type:'text',text:JSON.stringify({data:data ?? null})}]}})
    } catch {
      send(id,{result:{isError:true,content:[{type:'text',text:'工单 HTTP 服务不可用'}]}})
    }
  } else fail(-32601,'未知方法')
}
