import type { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import type { Subject } from './preferences.ts'
import { parseSource, type Source } from './library.ts'
import { cut, type Chunk } from './chunks.ts'
import { indexBM25 } from './bm25.ts'
import { binding, supplement } from './handoff.ts'
import { question } from './retrieval.ts'
import { openSnapshot } from './snapshot.ts'
import { weekMessages, deliverWeek } from './weekly.ts'
import { complete, type Message } from './model.ts'

export function initInbox(db:DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS document_inbox(
    project TEXT,id TEXT,version INTEGER NOT NULL CHECK(version>0),
    file TEXT NOT NULL,hash TEXT NOT NULL,bytes BLOB NOT NULL,
    PRIMARY KEY(project,id)
  ) STRICT`)
}

export function register(db:DatabaseSync,s:Omit<Source,'audience'>,bytes:Uint8Array) {
  const hash=createHash('sha256').update(bytes).digest('hex')
  db.prepare('INSERT INTO document_inbox VALUES(?,?,?,?,?,?)')
    .run(s.project,s.id,s.version,s.file,hash,bytes)
}

type Item=Omit<Source,'audience'> & {revision:number,hash:string}
export type Result=Item & {status:'成功'|'失败'|'待处理',reason:string,chunks:Chunk[]}

export function inventory(db:DatabaseSync,s:Subject) {
  return db.prepare(`SELECT d.project,d.id,d.version,d.file,d.hash,a.revision
    FROM document_inbox d JOIN evidence_access a
      ON d.project=a.project AND d.id=a.source AND d.version=a.version
    WHERE a.user=? AND a.project=? AND a.allowed=1 ORDER BY d.id`).all(s.user,s.project) as Item[]
}

function unchanged(db:DatabaseSync,s:Subject,items:Item[]) {
  if(JSON.stringify(items)!==JSON.stringify(inventory(db,s))) throw Error('资料范围已变，请重新核算')
}

async function processOne(db:DatabaseSync,s:Subject,item:Item):Promise<Result> {
  const {project,id,version,file,hash}=item
  const row=db.prepare(`SELECT d.bytes FROM document_inbox d JOIN evidence_access a
    ON d.project=a.project AND d.id=a.source AND d.version=a.version
    WHERE a.user=? AND a.project=? AND a.source=? AND a.version=? AND a.allowed=1 AND a.revision=?`)
    .get(s.user,project,id,version,item.revision)
  const bytes=row?.bytes
  if(!(bytes instanceof Uint8Array)) throw Error('资料范围已变，请重新核算')
  if(createHash('sha256').update(bytes).digest('hex')!==hash) throw Error('原文摘要不一致')
  let parsed
  try {
    parsed=await parseSource({project,id,version,file,audience:'team'},bytes)
  } catch(error) {
    if((error as NodeJS.ErrnoException).code!=='ERR_ENCODING_INVALID_ENCODED_DATA') throw error
    return {...item,status:'失败',reason:'无法按 UTF-8 读取',chunks:[]}
  }
  if(parsed.pages.some(page=>!page.trim()))
    return {...item,status:'待处理',reason:'存在无文本页，需识别或人工确认',chunks:[]}
  const chunks=parsed.pages.flatMap((body,i)=>cut({...parsed.source,hash,body,page:i+1},'line'))
  if(!chunks.some(c=>!c.text.trim().startsWith('#')))
    return {...item,status:'待处理',reason:'缺少可摘录的正文',chunks:[]}
  return {...item,status:'成功',reason:'',chunks}
}

export function totals(results:Result[]) {
  const total=results.length
  const ready=results.filter(r=>r.status==='成功')
  const missing=results.filter(r=>r.status!=='成功')
  return {total,ready,missing,ratio:total?ready.length/total:null}
}

export async function collect(db:DatabaseSync,s:Subject) {
  const items=inventory(db,s)
  const results:Result[]=[]
  for(const item of items) {
    results.push(await processOne(db,s,item))
  }
  unchanged(db,s,items)
  return {items,results,...totals(results)}
}

type Pack=Awaited<ReturnType<typeof collect>>
export function coverageText(pack:Pack) {
  if(pack.ratio===null) return '可见清单为空，覆盖率不可计算。'
  return ['可见资料处理 '+pack.ready.length+'/'+pack.total+'（'+Number((pack.ratio*100).toFixed(1))+'%）'+
    (pack.missing.length?'，仅汇总成功部分。':'，下列为逐份摘录。'),
    ...pack.missing.map(r=>r.status+' '+r.file+' · '+r.reason)].join('\n')
}

export function quote(row:Result) {
  const c=row.chunks.find(c=>c.id==='MIN' && binding({id:'M1',project:'PAY',text:c.text.trim()}).source==='M1')
    ?? row.chunks.find(c=>!c.text.trim().startsWith('#'))
  if(!c) throw Error('缺少可复核原文')
  return '['+c.key+'] '+c.text.trim()
}

export async function brief(db:DatabaseSync,s:Subject,
  ask=(messages:Message[])=>complete(messages,{maxTokens:64}),
  askQuestion?:Parameters<typeof supplement>[2]) {
  if(s.project!=='PAY') throw Error('项目不可用')
  const pack=await collect(db,s)
  const view=openSnapshot(db,s,'C51')
  function check() {
    unchanged(db,s,pack.items)
    const fresh=openSnapshot(db,s,'C51')
    if(JSON.stringify(fresh.live)!==JSON.stringify(view.live)) throw Error('证据权限已变')
  }
  const [,ticket,minute,delay]=view.sources
  if(ticket.body!=='PAY-103 阻塞 脱敏回调样本已延期。' || delay.body!=='T17 联调计划推迟。')
    throw Error('请重新核对业务事实')
  const top=indexBM25(pack.ready.flatMap(r=>r.chunks))(question).slice(0,3)
  const hit=top.find(({chunk:c})=>c.id===minute.id && c.version===minute.version && c.text.trim()===minute.body)
  const passage=hit?{id:'M1',project:s.project,text:hit.chunk.text.trim()}:undefined
  const answer=await supplement('阻塞编号：PAY-103',passage,askQuestion)
  check()
  const messages=weekMessages(view.current)
  const start=performance.now()
  const response=await ask(messages)
  const ms=Math.round(performance.now()-start)
  check()
  const delivery=deliverWeek(view.current,response.content)
  const risk=['[C51 / D v'+ticket.version+'] '+ticket.body,'[T17-E1] '+delay.body+'延期原因未核实。']
  const documents=[coverageText(pack),...pack.ready.map(quote)]
  const sections={summary:delivery.report,risk,documents}
  const report=[sections.summary,...risk,...documents].join('\n')
  return {question,sections,top:top.map(h=>h.chunk.key),answer,items:pack.items,
    results:pack.results.map(({chunks,...r})=>({...r,lines:chunks.length})),
    messages,response,ms,accepted:delivery.accepted,report}
}
