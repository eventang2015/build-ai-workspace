import { endpoint } from '../../src/model.ts'
import { readTickets,count } from '../../src/report.ts'
import { isDeepStrictEqual } from 'node:util'

const rows=readTickets(new URL('../000/pay.json',import.meta.url))
const {done,blocked}=count(rows)
const fields={done:{type:'integer',minimum:0,maximum:3},blocked:{type:'array',items:{type:'string'}}}
export function task(group) {
  if(!['short','long'].includes(group)) throw Error('未知负载')
  const short=group==='short'
  const expected=short?{done}:{done,blocked}
  const properties=short?{done:fields.done}:fields
  const schema={type:'object',properties,additionalProperties:false,required:Object.keys(properties)}
  const messages=[{role:'system',content:'根据本批工单回答 JSON。done 写已完成的工单数。'+
    (short?'':'blocked 按原顺序列出所有阻塞工单编号。')},
    {role:'user',content:JSON.stringify(rows)}]
  return {expected,request:{model:'qwen-local',messages,temperature:0,max_tokens:short?32:64,
    stream:true,stream_options:{include_usage:true},
    response_format:{type:'json_schema',json_schema:{name:'draft',strict:true,schema}}}}
}

export async function read(stream,start) {
  let first,content='',rest='',usage,finish,timings,ended=false
  for await(const chunk of stream.pipeThrough(new TextDecoderStream('utf-8',{fatal:true}))) {
    const lines=(rest+chunk).split('\n')
    rest=lines.pop()
    for(const line of lines) {
      if(!line.trim()) continue
      if(ended||!line.startsWith('data:')) throw Error('流格式不符')
      const value=line.slice(5).trim()
      if(value==='[DONE]') {ended=true;continue}
      const data=JSON.parse(value)
      const choice=data.choices?.[0]
      const part=choice?.delta?.content
      if(part) {
        if(typeof part!=='string'||finish) throw Error('正文异常')
        first??=Math.round(performance.now()-start)
        content+=part
      }
      if(choice?.finish_reason) finish=choice.finish_reason
      if(data.usage) usage=data.usage
      if(data.timings) timings=data.timings
    }
  }
  if(rest.trim()||!ended||first===undefined||finish!=='stop'||
    !Number.isSafeInteger(usage?.prompt_tokens)||!Number.isSafeInteger(usage?.completion_tokens)||
    usage.prompt_tokens<=0||usage.completion_tokens<=0) throw Error('缺少完整正文、结束标志或用量')
  return {first,complete:Math.round(performance.now()-start),result:{content,usage,finish},
    prefill:timings?.prompt_ms??null,decode:timings?.predicted_ms??null,cache:timings?.cache_n??null}
}

// 同一条响应分两路。计量端完整读取，业务端在等待首个数据块时超时。
export async function delayed(body,start) {
  const [meter,client]=body.tee()
  const deadline=AbortSignal.timeout(20)
  const blocked=client.pipeThrough(new TransformStream({
    async transform(chunk,out) {
      await new Promise(resolve=>setTimeout(resolve,100))
      deadline.throwIfAborted()
      out.enqueue(chunk)
    }
  }),{signal:deadline})
  const consume=read(blocked,start).then(()=>{throw Error('未触发预定超时')},error=>{
    if(error!==deadline.reason||error.name!=='TimeoutError') throw error
    return Math.round(performance.now()-start)
  })
  const [run,timeoutAt]=await Promise.all([read(meter,start),consume])
  return {...run,timeoutAt}
}

export async function stream(group,slow=false) {
  const {request,expected}=task(group)
  const start=performance.now()
  const response=await fetch(endpoint,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json',Connection:'close'},
    body:JSON.stringify(request),signal:AbortSignal.timeout(60000)})
  if(!response.ok||!response.body) throw Error('流式推理 HTTP '+response.status)
  const run=await (slow?delayed:read)(response.body,start)
  const accepted=isDeepStrictEqual(JSON.parse(run.result.content),expected)
  return {...run,expected,accepted}
}
