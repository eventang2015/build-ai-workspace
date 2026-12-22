import { readFileSync } from 'node:fs'

const phases=['prepare','draft','wait','check','rework','takeover'] as const

function record(value:unknown) {
  if(!value || typeof value!=='object' || Array.isArray(value)) throw Error('请逐行填写配对记录')
  return value as Record<string,unknown>
}

function name(value:unknown) {
  if(typeof value!=='string' || !value.trim() || value!==value.trim()) throw Error('标识或任务类型为空或有多余空格')
  return value
}

function count(value:unknown) {
  if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0) throw Error('秒数和计数均须为非负整数')
  return value
}

function duration(value:unknown,manual=false) {
  const input=record(value)
  const parts=phases.map(field=>count(input[field]))
  const total=parts.reduce((a,b)=>a+b,0)
  if(!Number.isSafeInteger(total)||total===0) throw Error('请核实完整任务用时')
  if(manual && (input.wait!==0 || input.takeover!==0)) throw Error('纯人工不能计入模型等待或失败接管')
  return {total,wait:parts[2]!,rework:parts[4]!,takeover:parts[5]!,
    delivered:input.delivered===null?null:count(input.delivered)}
}

export function median(values:number[]) {
  if(!values.length) return null
  const sorted=values.toSorted((a,b)=>a-b)
  const mid=Math.floor(sorted.length/2)
  return sorted.length%2?sorted[mid]!:(sorted[mid-1]!+sorted[mid]!)/2
}

function pair(value:unknown) {
  const row=record(value)
  const id=name(row.id),person=name(row.person),kind=name(row.kind)
  if(row.cycle!==1 && row.cycle!==2) throw Error('周期必须为 1 或 2')
  if(row.first!=='manual' && row.first!=='ai') throw Error('请登记先做哪一侧')
  const manual=duration(row.manual,true),ai=duration(row.ai)
  const raw=record(row.ai).raw
  const expected=count(row.expected)
  const original=raw===null?null:count(raw)
  const manualPass=manual.delivered===expected,aiPass=ai.delivered===expected
  const seconds=manual.total-ai.total
  return {id,person,kind,cycle:row.cycle,first:row.first,expected,manual,ai,original,
    originalPass:original===expected,manualPass,aiPass,pass:manualPass&&aiPass,
    seconds,reduction:seconds/manual.total*100}
}
type Pair=ReturnType<typeof pair>

function summary(rows:Pair[]) {
  const sum=(f:(r:Pair)=>number)=>rows.reduce((total,r)=>total+f(r),0)
  const manual=sum(r=>r.manual.total),ai=sum(r=>r.ai.total)
  const good=rows.filter(r=>r.pass)
  return {
    pairs:rows.length,manual,ai,wait:sum(r=>r.ai.wait),manualRework:sum(r=>r.manual.rework),
    aiRework:sum(r=>r.ai.rework),takeover:sum(r=>r.ai.takeover),
    takeovers:rows.filter(r=>r.ai.takeover>0).map(r=>r.id),
    rawFailures:rows.filter(r=>!r.originalPass).map(r=>r.id),
    manualFailures:rows.filter(r=>!r.manualPass).map(r=>r.id),
    aiFailures:rows.filter(r=>!r.aiPass).map(r=>r.id),
    quality:good.length===rows.length?'通过':'失败',
    aggregate:(manual-ai)/manual*100,median:median(rows.map(r=>r.reduction)),
    qualifying:good.length,qualifiedMedian:median(good.map(r=>r.reduction))
  }
}

export function evaluate(data:unknown) {
  const {source,pairs}=record(data)
  if(source!=='synthetic' && source!=='pilot') throw Error('请标明模拟或试点来源')
  if(!Array.isArray(pairs)||!pairs.length) throw Error('没有配对样本')
  const rows=pairs.map(pair)
  const ids=new Set<string>(),groups=new Map<string,Pair[]>()
  const kind=rows[0]!.kind
  for(const r of rows) {
    if(r.kind!==kind) throw Error('不同任务类型请分开分析')
    if(ids.has(r.id)) throw Error('配对编号重复')
    ids.add(r.id)
    const person=groups.get(r.person)??[]
    person.push(r)
    groups.set(r.person,person)
  }
  const people=[...groups].map(([person,list])=>({
    person,cycles:new Set(list.map(r=>r.cycle)).size,...summary(list)
  }))
  return {
    source,notice:source==='synthetic'?'模拟数据，仅验证算法，不能证明真实节时':'自报试点，需独立核查配对和质量证据',
    kind,rows,people,participants:people.length,reused:people.filter(p=>p.cycles===2).length,
    overall:summary(rows)
  }
}

if(import.meta.main) {
  const args=process.argv.slice(2)
  if(args.length>1) throw Error('只接受一个配对记录文件')
  const result=evaluate(JSON.parse(readFileSync(args[0]??new URL('./pairs.json',import.meta.url),'utf8')))
  console.log(JSON.stringify(result,null,2))
}
