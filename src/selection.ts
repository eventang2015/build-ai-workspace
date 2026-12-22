import { randomBytes } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { stage, publish, type Encode } from './revisions.ts'
import { initChunks } from './chunks.ts'
import { nearest } from './vector.ts'
import { team,readablePages } from './library.ts'
import { permission, transaction } from './snapshot.ts'
import { register, inventory } from './coverage.ts'
import { member } from './team.ts'
import { resolveOrder, type Subject } from './preferences.ts'
import { InvalidRequest, ReportDenied } from './errors.ts'

export function catalog(db:DatabaseSync,s:Subject) {
  return db.prepare(`SELECT d.id,d.version,d.file,d.hash,a.revision,
    CASE WHEN v.id IS NOT NULL AND v.hash=d.hash THEN '可用' WHEN p.state='可用' THEN '失效' ELSE coalesce(p.state,'待处理') END AS state
    FROM document_inbox d JOIN evidence_access a ON d.project=a.project AND d.id=a.source AND d.version=a.version
    LEFT JOIN sources b ON b.id=d.id AND b.project=d.project AND b.active=1
    LEFT JOIN versions v ON v.id=b.id AND v.version=d.version
    LEFT JOIN parsing p ON d.id=p.id
    WHERE a.user=? AND a.project=? AND a.allowed=1 ORDER BY d.id`).all(s.user,s.project) as
    {id:string,version:number,file:string,hash:string,revision:number,state:string}[]
}

export function selected(db:DatabaseSync,s:Subject,ids:string[]) {
  const rows=catalog(db,s).filter(r=>r.state==='可用' && ids.includes(r.id))
  if(!ids.length || ids.length!==rows.length) throw new ReportDenied('选中资料不可用')
  return rows
}

function state(db:DatabaseSync,id:string,value:string) {
  db.prepare('INSERT INTO parsing VALUES(?,?) ON CONFLICT(id) DO UPDATE SET state=excluded.state').run(id,value)
}

async function index(db:DatabaseSync,id:string,file:string,bytes:Uint8Array,encode:Encode) {
  if(!db.prepare('SELECT 1 FROM staged WHERE id=?').get(id)) stage(db,id,'add',file,bytes)
  state(db,id,'解析中')
  try {
    await publish(db,id,encode)
    state(db,id,'可用')
  } catch(error) {
    if((error as NodeJS.ErrnoException).code==='ERR_ENCODING_INVALID_ENCODED_DATA' ||
       (error instanceof Error && /编码超过 512|尚有空白页/.test(error.message))) {
      state(db,id,error instanceof Error && error.message==='尚有空白页'?'待处理':'解析失败')
      return
    }
    state(db,id,'处理异常')
    throw error
  }
}

export async function prepareFiles(db:DatabaseSync,encode:Encode) {
  initChunks(db)
  db.exec('CREATE TABLE IF NOT EXISTS parsing(id TEXT PRIMARY KEY,state TEXT NOT NULL) STRICT')
  const s={user:'林',project:'PAY'}
  for(const r of inventory(db,s)) {
    if(!['MIN','REQ','KEEP','IMG','BAD'].includes(r.id)) continue
    if(db.prepare('SELECT 1 FROM versions WHERE id=? AND version=?').get(r.id,r.version)) continue
    const status=db.prepare('SELECT state FROM parsing WHERE id=?').get(r.id)
    if(status && !['解析中','处理异常'].includes(String(status.state))) continue
    const row=db.prepare('SELECT bytes FROM document_inbox WHERE project=? AND id=?').get(s.project,r.id)!
    await index(db,r.id,r.file,row.bytes as Uint8Array,encode)
  }
}

export async function upload(db:DatabaseSync,token:string,input:unknown,encode:Encode) {
  const s=member(db,token,'PAY')
  if(!input || typeof input!=='object' || Object.keys(input).sort().join()!=='base64,file,project')
    throw new InvalidRequest('请选择文件')
  const {project,file,base64}=input as Record<string,unknown>
  if(project!=='PAY' || typeof file!=='string' || !/^[a-zA-Z0-9_-]{1,60}\.md$/.test(file) ||
     typeof base64!=='string' || base64.length>45000) throw new InvalidRequest('请使用英文、数字、短横线或下划线命名的 Markdown')
  const bytes=Buffer.from(base64,'base64')
  if(!bytes.length || bytes.length>32768 || bytes.toString('base64')!==base64)
    throw new InvalidRequest('请提供不超过 32 KiB 的非空原文')
  const id='U'+randomBytes(6).toString('hex').toUpperCase()
  transaction(db,()=>{
    register(db,{id,project,file,version:1},bytes)
    permission(db,s,id,1,true)
    state(db,id,'解析中')
  })
  await index(db,id,file,bytes,encode)
  member(db,token,project)
  const row=catalog(db,s).find(r=>r.id===id)
  if(!row) throw new ReportDenied()
  return row
}

export function projectView(db:DatabaseSync,token:string,project:string) {
  const s=member(db,token,project)
  const drafts=db.prepare(`SELECT t.id,t.created,d.id AS draft FROM tasks_weekly t JOIN drafts d ON t.id=d.task
    WHERE t.user=? AND t.project=? AND t.state='ready' ORDER BY t.created DESC,t.id`).all(s.user,project)
  return {project,files:catalog(db,s),drafts,preference:resolveOrder(db,s)}
}

export function original(db:DatabaseSync,s:Subject,id:string) {
  const [row]=selected(db,s,[id])
  const pages=readablePages(db,{...team,ids:[id]}).filter(p=>p.version===row.version && p.hash===row.hash)
  if(!pages.length) throw new ReportDenied()
  return {file:row.file,version:row.version,pages:pages.map(p=>({page:p.page,body:p.body}))}
}

export async function retrieveSelected(db:DatabaseSync,s:Subject,ids:string[],encode:Encode) {
  const vector=await encode('PAY 项目本周交付要求、风险和下周计划')
  return selected(db,s,ids).map(r=>{
    const hits=nearest(db,{...team,ids:[r.id]},vector,4)
    const hit=hits.find(h=>!h.chunk.text.trim().startsWith('#'))
    if(!hit || hit.chunk.version!==r.version || hit.chunk.text.length>200)
      throw new InvalidRequest('请提供包含短正文的文件，每行不超过 200 字符')
    return {id:r.id,version:r.version,file:r.file,key:hit.chunk.key,page:hit.chunk.page,
      text:hit.chunk.text,distance:hit.distance}
  })
}
