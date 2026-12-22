import { createHash, randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { blob, fingerprint } from './vector.ts'
import { checkScope, type Subject } from './preferences.ts'
import { formatState, summarize, type Detail } from './format.ts'
import { locate, withCitation } from './indexed.ts'
import { binding } from './handoff.ts'
import { enrich } from './retrieval.ts'
import type { Encode } from './revisions.ts'

type Kind='format'|'fact'
type Pointer={kind:Kind,ref:string}
type Entry=Pointer & {id:string,expires:number,model:string,digest:string}
type Source={text:string,detail?:Detail,key?:string}
const digest=(text:string)=>createHash('sha256').update(text).digest('hex')
export const maxDistance=0.55

export function initRecall(db:DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS memory_vectors (
    id TEXT PRIMARY KEY, user TEXT NOT NULL, project TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('format','fact')),
    ref TEXT NOT NULL, expires INTEGER NOT NULL, model TEXT NOT NULL,
    digest TEXT NOT NULL, value BLOB NOT NULL CHECK(length(value)=2048),
    UNIQUE(user,project,kind,ref)
  ) STRICT;
  CREATE INDEX IF NOT EXISTS memory_owner ON memory_vectors(user,project,expires);
  CREATE TRIGGER IF NOT EXISTS forget_vector AFTER DELETE ON report_detail
    BEGIN DELETE FROM memory_vectors WHERE kind='format' AND ref=OLD.id; END;
  CREATE TRIGGER IF NOT EXISTS replace_vector AFTER UPDATE OF id ON report_detail
    BEGIN DELETE FROM memory_vectors WHERE kind='format' AND ref=OLD.id; END;`)
}

function resolve(db:DatabaseSync,scope:Subject,p:Pointer):Source|undefined {
  if (p.kind==='format') {
    const current=formatState(db,scope)
    if (current.id!==p.ref || !current.detail) return
    return {text:'周报的格式偏好是'+(current.detail==='摘要'?'只写简短摘要':'保留工单明细'),detail:current.detail}
  }
  if (scope.project!=='PAY' || !p.ref.startsWith('MIN:')) return
  const item=locate(db,p.ref)
  if (!item) return
  const {owner,due,source}=binding({id:'M1',project:'PAY',text:item.text})
  if (source==='无') return
  return {text:`PAY-103 脱敏回调样本的交付约定，${owner}，${due}`,key:p.ref}
}

export async function remember(db:DatabaseSync,scope:Subject,p:Pointer,expires:number,encode:Encode) {
  checkScope(scope)
  if (!Number.isSafeInteger(expires)) throw Error('需要毫秒时间戳')
  const source=resolve(db,scope,p)
  if (!source) throw Error('没有可索引的已确认来源')
  const value=blob(await encode(source.text))
  db.exec('BEGIN IMMEDIATE')
  try {
    if (resolve(db,scope,p)?.text!==source.text) throw Error('编码时来源失效')
    const id=randomUUID()
    db.prepare(`INSERT INTO memory_vectors VALUES(?,?,?,?,?,?,?,?,?)
      ON CONFLICT(user,project,kind,ref) DO UPDATE SET id=excluded.id,expires=excluded.expires,
        model=excluded.model,digest=excluded.digest,value=excluded.value`)
      .run(id,scope.user,scope.project,p.kind,p.ref,expires,fingerprint,digest(source.text),value)
    db.exec('COMMIT')
    return id
  } catch (e) {db.exec('ROLLBACK');throw e}
}

function verify(db:DatabaseSync,scope:Subject,item:Entry) {
  if (item.model!==fingerprint) throw Error('记忆向量模型不符')
  const source=resolve(db,scope,item)
  if (source && digest(source.text)!==item.digest) throw Error('来源摘要不符')
  return source
}

export async function recall(db:DatabaseSync,scope:Subject,query:string,encode:Encode,now=Date.now) {
  checkScope(scope)
  const vector=blob(await encode(query))
  db.exec('SAVEPOINT memory_read')
  try {
    const entries=db.prepare(`SELECT id,kind,ref,expires,model,digest FROM memory_vectors
      WHERE user=? AND project=? AND expires>? ORDER BY id`)
      .all(scope.user,scope.project,now()) as Entry[]
    const allowed=entries.filter(row=>verify(db,scope,row))
    const rows=db.prepare(`SELECT id,kind,vec_distance_cosine(value,?) AS distance FROM memory_vectors
      WHERE id IN (SELECT value FROM json_each(?)) ORDER BY distance,id`)
      .all(vector,JSON.stringify(allowed.map(r=>r.id))) as {id:string,kind:Kind,distance:number}[]
    if (rows.some(r=>!Number.isFinite(r.distance))) throw Error('记忆向量距离无效')
    const hits=rows.filter(r=>r.distance<=maxDistance)
    return {scoped:entries.length,invalid:entries.length-allowed.length,rows,ids:hits.map(r=>r.id)}
  } finally {db.exec('RELEASE memory_read')}
}

export function reconsider(db:DatabaseSync,scope:Subject,ids:string[],now=Date.now) {
  checkScope(scope)
  const read=db.prepare(`SELECT id,kind,ref,expires,model,digest FROM memory_vectors
    WHERE user=? AND project=? AND id=?`)
  const time=now()
  const reasons:string[]=[]
  const sources:Source[]=[]
  for (const id of new Set(ids)) {
    const entry=read.get(scope.user,scope.project,id) as Entry|undefined
    if (!entry) { reasons.push('范围外或已移除');continue }
    if (entry.expires<=time) { reasons.push('过期');continue }
    const source=verify(db,scope,entry)
    if (!source) { reasons.push('来源失效');continue }
    reasons.push(entry.kind==='format'?'采用偏好':'采用事实指针')
    sources.push(source)
  }
  return {reasons,detail:sources.find(s=>s.detail)?.detail??'明细',
    keys:sources.flatMap(s=>s.key?[s.key]:[])}
}

export async function deliver(db:DatabaseSync,scope:Subject,draft:string,ids:string[],
  now=Date.now,ask?:Parameters<typeof enrich>[3]) {
  if (scope.project!=='PAY') throw Error('仅支持 PAY 周报')
  const before=reconsider(db,scope,ids,now)
  const report=await withCitation(db,draft,before.keys,ask)
  const current=reconsider(db,scope,ids,now)
  if (JSON.stringify(before)!==JSON.stringify(current)) throw Error('生成中记忆失效，请重新查询')
  const full=report.full
  const markdown=current.detail==='摘要'?summarize(full):full
  return {selection:current,messages:report.messages,raw:report.raw,errors:report.errors,ms:report.ms,markdown}
}
