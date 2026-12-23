type Time={queued:number,first:number,complete:number,elapsed:number}
export type Run=Time&{key:string,group:'short'|'long',state:'timeout'|'sent'|'interrupted',
  input:number,output:number}
export function distribution(samples:number[]) {
  const items=samples.toSorted((a,b)=>a-b)
  if(items.some(v=>!Number.isFinite(v)||v<0)) throw Error('时间记录不合法')
  if(!items.length) return null
  return {n:items.length,p50:items[Math.ceil(items.length/2)-1],p95:items[Math.ceil(items.length*.95)-1],
    max:items.at(-1)}
}
export function report(rows:Run[],receipts:string[],wall:number) {
  if(!Number.isFinite(wall)||wall<0) throw Error('时间窗口不合法')
  const done=new Set(receipts)
  if(done.size!==receipts.length) throw Error('重复交付')
  const costs=new Map<string,number>()
  let input=0,output=0,spent=0
  for(const r of rows) {
    if(!r.key||!['short','long'].includes(r.group)||!['timeout','sent','interrupted'].includes(r.state)||
       ![r.input,r.output].every(n=>Number.isSafeInteger(n)&&n>0)||
       ![r.queued,r.first,r.complete,r.elapsed].every(n=>Number.isFinite(n)&&n>=0)||
       r.first>r.complete||r.complete>r.elapsed) throw Error('尝试记录不完整')
    if(costs.get(r.key)===1) throw Error('已交付任务又推理')
    costs.set(r.key,r.state==='timeout'?0:1)
    input+=r.input
    output+=r.output
    spent+=r.elapsed
  }
  if([...costs].some(([key,n])=>done.has(key)!==!!n)||receipts.some(k=>!costs.has(k)))
    throw Error('尝试和回执不一致')
  const per=(value:number)=>done.size?value/done.size:null
  const stats=(set:Run[])=>({
    queue:distribution(set.map(r=>r.queued)),
    first:distribution(set.map(r=>r.first)),
    afterFirst:distribution(set.map(r=>r.complete-r.first)),
    generation:distribution(set.map(r=>r.complete)),
    worker:distribution(set.map(r=>r.elapsed)),
    endToEnd:distribution(set.map(r=>r.queued+r.elapsed))
  })
  return {attempts:rows.length,successes:done.size,input,output,spent,wall,
    perDelivery:{tokens:per(input+output),workerMs:per(spent),wallMs:per(wall),currency:null},
    all:stats(rows),short:stats(rows.filter(r=>r.group==='short')),long:stats(rows.filter(r=>r.group==='long'))}
}
