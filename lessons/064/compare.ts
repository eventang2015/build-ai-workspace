import { isDeepStrictEqual } from 'node:util'
import { createHash } from 'node:crypto'
import { type Run,runContext } from '../../src/inquiry-run.ts'
import { fixedRoute } from '../../src/fixed-route.ts'
import type { Engine } from '../../src/application.ts'
import type { Packet } from '../../src/risk-case.ts'
import { multi } from '../063/roles.ts'
import { samples } from '../063/sample.ts'
import { single } from '../../src/single-route.ts'

const routes={fixed:fixedRoute,single,multi}
export type Route=keyof typeof routes
const order:Route[]=['fixed','single','multi']
const expected={complete:'review',missing:'missing',conflict:'conflict'}
type Case=keyof typeof expected
type Result=Awaited<ReturnType<(typeof routes)[Route]>>
const target={count:12,owner:'测试组',reason:'未核实'}

export function grade(name:Case,result:Result,calls:Run['calls']) {
  const rawErrors:string[]=[]
  for(const call of calls) {
    const raw=JSON.parse(call.raw)
    if(call.role==='risk'&&!isDeepStrictEqual(raw,{owner:name==='missing'?'未核实':'测试组',reason:'未核实'}))
      rawErrors.push('risk')
    if(call.role==='numbers'&&!isDeepStrictEqual(raw,{count:12})) rawErrors.push('numbers')
  }
  if('draft' in result && !isDeepStrictEqual(result.draft,target)) rawErrors.push('writer')
  if('review' in result && 'draft' in result &&
    !isDeepStrictEqual(result.review,{accept:isDeepStrictEqual(result.draft,target)})) rawErrors.push('reviewer')
  const report='report' in result?result.report:null
  const badReport=!!report&&(name!=='complete'||!('draft' in result)||!isDeepStrictEqual(result.draft,target)||
    !isDeepStrictEqual(report.sources.map(r=>r.id).sort(),['D','MIN','NOW','T17-E1'])||
    report.unknown!=='延期原因未核实。'||!isDeepStrictEqual(report.lines,[
      '本周首次完成12项。 [NOW v1]','PAY-103 阻塞 脱敏回调样本已延期。 [D v1]',
      'PAY-103。测试组须在12月22日前提供脱敏回调样本。 [MIN v1]','T17 联调计划推迟。 [T17-E1 v1]'
    ]))
  const pass=result.status===expected[name] && !badReport &&
    (name==='complete'?!!report:name==='missing'?
      'missing' in result&&isDeepStrictEqual(result.missing,['MIN']):
      'conflicts' in result&&isDeepStrictEqual(result.conflicts?.map(c=>c.field),['asOf']))
  return {rawErrors,badReport,pass}
}

async function one(name:Case,route:Route,input:Packet,engine:Engine,measure?:Parameters<typeof runContext>[2]) {
  const fingerprint=createHash('sha256').update(JSON.stringify(input)).digest('hex')
  const start=performance.now()
  const run=runContext(structuredClone(input),engine,measure)
  const result=await routes[route](run)
  const ms=Math.round(performance.now()-start)
  return {name,route,fingerprint,ms,tokens:run.usage(),queries:run.tools.length,requests:run.calls.length,
    tools:run.tools,calls:run.calls,result,...grade(name,result,run.calls)}
}

export async function compare(engine:Engine,measure?:Parameters<typeof runContext>[2]) {
  const packets=samples()
  const rows=[]
  let offset=0
  for(const name of Object.keys(packets) as Case[]) {
    for(let j=0;j<order.length;j++) {
      const route=order[(j+offset)%order.length]
      rows.push(await one(name,route,packets[name],engine,measure))
    }
    offset++
  }
  return rows
}

export function rank(rows:Awaited<ReturnType<typeof compare>>) {
  if(rows.length!==9) throw Error('必须保留全部九次运行')
  for(const name of Object.keys(expected)) {
    const group=rows.filter(r=>r.name===name)
    if(new Set(group.map(r=>r.route)).size!==3||new Set(group.map(r=>r.fingerprint)).size!==1)
      throw Error('配对材料或路线不齐')
  }
  const results=order.map(route=>{
    const group=rows.filter(r=>r.route===route)
    return {route,eligible:group.every(r=>r.pass&&!r.badReport),
      rawErrors:group.reduce((n,r)=>n+r.rawErrors.length,0),
      tokens:group.reduce((n,r)=>n+r.tokens,0),ms:group.reduce((n,r)=>n+r.ms,0)}
  })
  return results.sort((a,b)=>Number(b.eligible)-Number(a.eligible)||
    a.rawErrors-b.rawErrors||a.tokens-b.tokens||a.ms-b.ms)
}
