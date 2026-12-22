import { authorize,demoSession,type Detail,type ReadTool } from './tools.ts'

export type Source={port:number,key:string}
type Issue={seq:number,id:string,code:string,version:number,source:string,note:string}
const ticket=/^PAY-[1-9][0-9]*$/
const integer=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>0
const string=(s:unknown):s is string=>typeof s==='string'&&s.length>0
const object=(o:unknown):o is Record<string,unknown>=>!!o&&typeof o==='object'&&!Array.isArray(o)
function issue(v:unknown):Issue {
  if(!object(v)||!integer(v.seq)||!string(v.id)||!ticket.test(v.id)||!string(v.code)||
    !integer(v.version)||!string(v.source)||!string(v.note)) throw Error('行格式')
  const {seq,id,version,code,source,note}=v
  return {seq,id,version,code,source,note}
}

export type Boundary={
  project:'PAY',watermark:number|null,expected:string[],pages:string[][],duplicates:number,
  unique:number,unknown:string[],problem:string|null
}

export async function collect(source:Source,signal?:AbortSignal,limit=1500) {
  const log:Boundary={project:'PAY',watermark:null,expected:[],pages:[],duplicates:0,unique:0,unknown:[],problem:null}
  const data=new Map<string,Issue>()
  const seen=new Set<string>()
  const fail=(problem:string)=>({log:{...log,problem},rows:null})
  if(!integer(source.port)||source.port>65535||!string(source.key)) throw Error('缺少测试连接')
  const url='http://127.0.0.1:'+source.port+'/projects/PAY/tickets'
  async function fetchPage(cursor?:string) {
    const timeout=AbortSignal.timeout(limit)
    const res=await fetch(url+(cursor?'?cursor='+encodeURIComponent(cursor):''),{
      headers:{Authorization:'Bearer '+source.key},redirect:'error',
      signal:signal?AbortSignal.any([signal,timeout]):timeout})
    if(!res.ok) throw Error('HTTP '+res.status)
    const page:unknown=await res.json()
    if(!object(page)) throw Error('分页格式')
    return page
  }
  try {
    const start=await fetchPage()
    if(!integer(start.watermark)||!Array.isArray(start.expected)||start.expected.length>100||
       !start.expected.every(id=>string(id)&&ticket.test(id))) return fail('清单格式')
    const expected=new Set<string>(start.expected)
    if(expected.size!==start.expected.length) return fail('清单重复')
    log.watermark=start.watermark
    log.expected=[...expected]
    let cursor=start.next
    do {
      if(!string(cursor)||seen.has(cursor)||seen.size>=100) return fail('游标异常')
      seen.add(cursor)
      const page=await fetchPage(cursor)
      if(page.watermark!==log.watermark) return fail('水位变化')
      if(!Array.isArray(page.rows)||page.rows.length>2) return fail('页大小异常')
      const ids:string[]=[]
      for(const value of page.rows) {
        const row=issue(value)
        if(!expected.has(row.id)||row.seq>log.watermark) return fail('清单外记录')
        const prior=data.get(row.id)
        if(prior) {
          if(JSON.stringify(prior)!==JSON.stringify(row)) return fail('同号内容冲突')
          log.duplicates++
        }
        data.set(row.id,row)
        log.unique=data.size
        ids.push(row.id)
      }
      log.pages.push(ids)
      cursor=page.next
    } while(cursor!==null)
    if(data.size!==expected.size) return fail('缺少工单')
    const rows:Detail[]=[]
    for(const id of expected) {
      const {code,note,version,source}=data.get(id)!
      if(code!=='DONE'&&code!=='HOLD') log.unknown.push(id)
      else rows.push({id,status:code==='DONE'?'已完成':'阻塞',note,source,version})
    }
    if(log.unknown.length) return fail('状态未映射')
    return {log,rows}
  } catch(e) {
    if(signal?.aborted) throw signal.reason
    if(e instanceof Error&&e.name==='TimeoutError') return fail('请求超时')
    if(e instanceof Error&&['HTTP 403','HTTP 400','分页格式','行格式'].includes(e.message)) return fail(e.message)
    if(e instanceof TypeError||e instanceof SyntaxError) return fail('传输或解析失败')
    throw e
  }
}

export function paged(source:Source,record:(b:Boundary)=>void):ReadTool {
  return async(input,signal)=>{
    const action=authorize(demoSession,input)
    if(typeof action==='string') throw Error(action)
    const {log,rows}=await collect(source,signal)
    record(log)
    if(!rows) throw Error('覆盖不足，'+log.problem)
    return action.name==='listTickets'?rows.map(({id,status})=>({id,status})):
      rows.find(r=>r.id===action.args.id)
  }
}
