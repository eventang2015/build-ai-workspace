import type { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { member } from './team.ts'
import { transaction } from './snapshot.ts'
import { InvalidRequest,ReportDenied } from './errors.ts'
import { count,readTickets } from './report.ts'

export const allowed=['统计状态','列出阻塞'] as const
export type Operation=typeof allowed[number]
export const codeEnabled=false
export const schema={type:'object',additionalProperties:false,
  properties:{operation:{type:'string',enum:allowed}},required:['operation']}
export const source='PAY-BATCH'
const original=new URL('../lessons/000/pay.json',import.meta.url)
const hash=(value:string)=>createHash('sha256').update(value).digest('hex')

function readBatch() {
  const rows=readTickets(original)
  if(rows.some(row=>!row.id.startsWith('PAY-'))) throw new InvalidRequest('工单项目不符')
  return rows
}

export function begin(db:DatabaseSync,token:string,intent:Operation) {
  if(!allowed.includes(intent)) throw new InvalidRequest('未知分析')
  function authorize() {
    const scope=member(db,token,'PAY')
    const grant=db.prepare(`SELECT revision FROM evidence_access
      WHERE user=? AND project='PAY' AND source=? AND version=1 AND allowed=1`).get(scope.user,source)
    const role=db.prepare("SELECT role FROM project_rights JOIN export_rights USING(project,user) WHERE project='PAY' AND user=?").get(scope.user)?.role
    if(!grant||role!=='writer') throw new ReportDenied()
    return grant.revision
  }
  const revision=transaction(db,authorize)
  const rows=readBatch()
  const digest=hash(JSON.stringify(rows))
  function verify() {
    if(revision!==authorize()) throw new ReportDenied()
    const current=readBatch()
    if(hash(JSON.stringify(current))!==digest) throw Error('工单已变化')
    return current
  }
  function run(input:unknown) {
    // 接口只处理 JSON。请求不能提供程序、输入位置、输出文件名或身份。
    if(!input||typeof input!=='object'||Array.isArray(input)||
       Object.keys(input).join()!=='operation'||!('operation' in input)||input.operation!==intent)
      throw new InvalidRequest('只接受已确认的固定分析')
    return transaction(db,()=>{
      verify()
      const facts=count(rows)
      const data=intent==='统计状态'?{done:facts.done,blocked:facts.blocked.length}:facts.blocked
      return JSON.stringify({source,version:1,digest,operation:intent,data})
    })
  }
  function deliver(text:string) {
    return transaction(db,()=>{
      const tickets=verify()
      const blocked=tickets.filter(r=>r.status==='阻塞').map(r=>r.id)
      const data=intent==='统计状态'?{done:tickets.length-blocked.length,blocked:blocked.length}:blocked
      const expected={source,version:1,digest,operation:intent,data}
      if(!isDeepStrictEqual(JSON.parse(text),expected)||text!==JSON.stringify(expected))
        throw Error('导出复核失败')
      return Buffer.from(text,'utf8')
    })
  }
  return {run,deliver}
}
