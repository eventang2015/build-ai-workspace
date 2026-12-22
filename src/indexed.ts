import { existsSync } from 'node:fs'
import { openVectors } from './vector.ts'
import { openEncoder } from '../encoder/runtime.mjs'
import type { DatabaseSync } from 'node:sqlite'
import { readablePages, team } from './library.ts'
import { readableChunks } from './chunks.ts'
import { hybrid } from './hybrid.ts'
import { byRule } from './rerank.ts'
import { enrich, question } from './retrieval.ts'
import { runTask } from './workspace.ts'
import type { Encode } from './revisions.ts'

export async function search(db:DatabaseSync,encode:Encode,query=question) {
  const {ranking,vectors} = await hybrid(db,team,query,encode)
  const hits = byRule(query,ranking.slice(0,5),c=>['MIN','REQ','NEAR','NEW'].includes(c.id))
    .filter(row=>row.valid).slice(0,3)
  return {keys:hits.map(h=>h.key),distances:vectors.map(v=>({key:v.chunk.key,distance:v.distance}))}
}

export function locate(db:DatabaseSync,key:string) {
  db.exec('SAVEPOINT locate')
  try {
    const c = readableChunks(db,team,'line',key)[0]
    if (!c) return
    const p = readablePages(db,team).find(p=>p.id===c.id && p.version===c.version && p.page===c.page)
    if (!p) return
    return {file:p.file,label:`${p.file} · v${p.version} · 第 ${p.page} 页 · [${c.start}, ${c.end})`,text:c.text}
  } finally { db.exec('RELEASE locate') }
}

export async function withCitation(db:DatabaseSync,draft:string,keys:string[],ask?:Parameters<typeof enrich>[3]) {
  const report = await enrich(db,draft,keys,ask,[
    {role:'user',content:'阻塞编号：EX-8\n原文：[M7] EX-8。样例组须在10月5日前提供脱敏回调样本。'},
    {role:'assistant',content:'{"blocked":"EX-8","owner":"样例组","due":"10月5日前","source":"M7"}'}
  ])
  const location = report.key && locate(db,report.key)
  if (report.key && !location) throw Error('交付前引用已失效')
  return {...report,full:report.markdown+(location?'\n出处：'+location.label:'')}
}

// 复用周报 Skill 和 MCP 工单读取。只把当前服务端批准的原文交给补充步骤。
export function indexedTasks(db:DatabaseSync,encode:Encode,
  observe?:(report:Awaited<ReturnType<typeof enrich>>)=>void):typeof runTask {
  return async (task,ask)=>{
    const base = await runTask(task,ask)
    if (task.kind!=='draft' || task.sample!=='pay' || !base.markdown) return base
    const {keys} = await search(db,encode)
    const report = await withCitation(db,base.markdown,keys)
    observe?.(report)
    return {markdown:report.full}
  }
}

export async function openIndexed() {
  const path = '.local/pay-index.sqlite'
  if (!existsSync(path)) throw Error('请先运行 npm run revise -- init')
  const db = openVectors(path)
  try {
    const engine = await openEncoder()
    return {
      run:indexedTasks(db,engine.encode),
      close:async()=>{db.close(); await engine.close()}
    }
  } catch (e) {db.close(); throw e}
}
