import { trace,ROOT_CONTEXT,SpanStatusCode } from '@opentelemetry/api'
import { TracerProvider,SimpleSpanProcessor,InMemorySpanExporter } from '@opentelemetry/sdk-trace'
import { observing } from '../src/steps.ts'

const versions={
  draft:'pay-v4',waiting:'local-1',run:'task-1',list:'mcp-1',detail:'mcp-1',
  retrieve:'bge-q8-1',verify:'first-1',approve:'review-1',handoff:'supplement-1',
  handoffSearch:'minutes-1',handoffCheck:'binding-1'
}

const millis=([s,n])=>s*1000+n/1e6
const round=n=>Math.round(n*1000)/1000

export function traceBook(mode) {
  const exporter=new InMemorySpanExporter()
  const provider=new TracerProvider({spanProcessors:[new SimpleSpanProcessor({exporter})]})
  const tracer=provider.getTracer('pay','1')
  const books=new Map()
  const model=mode==='qwen'?'qwen-6a1a2eb6d156':'fixed'
  const components={...versions,model,handoffModel:model}
  function begin(task,name,parent=ROOT_CONTEXT) {
    if(!Object.hasOwn(components,name)) throw Error('未知阶段')
    return tracer.startSpan(name,{attributes:{task,version:components[name]}},parent)
  }
  function collect() {
    for(const span of exporter.getFinishedSpans()) {
      const {task,version,value}=span.attributes
      const book=books.get(task)
      if(!book) continue
      const {traceId,spanId}=span.spanContext()
      const start=millis(span.startTime)
      book.rows.push({traceId,spanId,parent:span.parentSpanContext?.spanId??null,
        name:span.name,version,start:round(start),end:round(start+millis(span.duration)),
        ms:round(millis(span.duration)),failed:span.status.code===SpanStatusCode.ERROR,value:value??null})
      if(book.rows.length>48) {book.rows.shift();book.partial=true}
    }
    exporter.reset()
  }
  function finish(span,error=false) {
    if(error) span.setStatus({code:SpanStatusCode.ERROR})
    span.end()
    collect()
  }
  async function measured(task,name,parent,work,metric,children=false) {
    const span=begin(task,name,parent)
    try {
      const result=await (children?inside(task,trace.setSpanContext(ROOT_CONTEXT,span.spanContext()),work):work())
      if(metric) {
        const n=metric(result)
        if(Number.isSafeInteger(n)&&n>=0&&n<=3) span.setAttribute('value',n)
      }
      finish(span)
      return result
    } catch(error) {
      finish(span,true)
      throw error
    }
  }
  // 观察器只收到阶段名和受限计数，不采集业务参数、模型文本和异常消息。
  function inside(task,context,work) {
    return observing((name,action,metric)=>measured(task,name,context,action,metric),work)
  }
  let tail=Promise.resolve()
  async function dispatch(task,execute) {
    if(!/^[0-9a-f-]{36}$/.test(task)) throw Error('任务编号无效')
    const root=begin(task,'draft')
    const context=trace.setSpanContext(ROOT_CONTEXT,root.spanContext())
    if(books.size===32) books.delete(books.keys().next().value)
    books.set(task,{context,rows:[],attempts:[],partial:false})
    const wait=begin(task,'waiting',context)
    // 单企业内的生成按登记顺序排队。始终释放下一项，失败仍返回原调用方。
    const previous=tail
    let release
    tail=new Promise(resolve=>{release=resolve})
    await previous
    finish(wait)
    try {
      const result=await measured(task,'run',context,execute,null,true)
      finish(root)
      return result
    } catch(error) {
      finish(root,true)
      throw error
    } finally {release()}
  }
  function related(task,name,action) {
    const book=books.get(task)
    if(!book) return action()
    return measured(task,name,book.context,action,null,true)
  }
  function attempt(task,event) {
    const book=books.get(task)
    if(!book) return
    const {kind,policy,profile,window,cap,measured,ms,input,output,status,externalBill,simulated}=event
    book.attempts.push({kind,policy,profile,window,cap,measured,ms,input,output,status,externalBill,simulated})
    if(book.attempts.length>32) {book.attempts.shift();book.partial=true}
  }
  async function read(task) {
    await provider.forceFlush()
    collect()
    const book=books.get(task)
    return {task,attempts:book?.attempts.slice()??[],partial:!!book?.partial,rows:book?.rows.toSorted((a,b)=>a.start-b.start)??[]}
  }
  return {dispatch,related,read,attempt,close:()=>provider.shutdown()}
}
