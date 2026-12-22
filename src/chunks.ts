import type { DatabaseSync } from 'node:sqlite'
import { readablePages, type Page, type Scope } from './library.ts'

export type Segment = {start:number,end:number,path:string,text:string}
export type Chunk = Segment & {key:string,id:string,version:number,page:number}
export type Strategy = 'fixed'|'overlap'|'heading'|'line'

export function windows(body:string,width:number,overlap:number):Segment[] {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(overlap) ||
      width < 2 || overlap < 0 || overlap >= width) throw Error('切分参数无效')
  const result:Segment[] = []
  // UTF-16 的低代理项前面不能落刀。
  const insidePair = (i:number) => i>0 && i<body.length && /[\uDC00-\uDFFF]/.test(body[i])
  for (let start=0; start<body.length;) {
    let end = Math.min(body.length,start+width)
    if (insidePair(end)) end--
    result.push({start,end,path:'',text:body.slice(start,end)})
    if (end === body.length) break
    let next = end-overlap
    if (insidePair(next)) next--
    start = next>start ? next : end
  }
  return result
}

export function sections(body:string):Segment[] {
  const path:string[] = []
  const result:Segment[] = []
  let start = 0
  function emit(end:number) {
    const text = body.slice(start,end)
    if (text.trim()) result.push({start,end,path:path.filter(Boolean).join(' / '),text})
  }
  for (const match of body.matchAll(/^(#{1,6})[ \t]+(.+)$/gm)) {
    emit(match.index)
    path.length = match[1].length-1
    path.push(match[2].trim())
    start = match.index
  }
  emit(body.length)
  return result
}

function reference(id:string,version:number,page:number,strategy:Strategy,part:Segment) {
  return [encodeURIComponent(id),version,page,strategy,part.start,part.end].join(':')
}

export function lines(body:string):Segment[] {
  return Array.from(body.matchAll(/[^\r\n]+/g),match => ({
    start:match.index,end:match.index+match[0].length,path:'',text:match[0]
  })).filter(p => p.text.trim())
}

export function cut(page:Page,strategy:Strategy):Chunk[] {
  const {id,version,body} = page
  const parts = strategy === 'line' ? lines(body) : strategy === 'heading' ? sections(body) : windows(body,35,strategy === 'overlap' ? 22 : 0)
  return parts.map(part => ({
    ...part,id,version,page:page.page,
    key:reference(id,version,page.page,strategy,part)
  }))
}

export function initChunks(db:DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS chunks (
    key TEXT PRIMARY KEY, id TEXT NOT NULL, version INTEGER NOT NULL, page INTEGER NOT NULL,
    strategy TEXT NOT NULL, start INTEGER NOT NULL CHECK(start>=0), end INTEGER NOT NULL CHECK(end>start),
    path TEXT NOT NULL, text TEXT NOT NULL,
    FOREIGN KEY(id,version,page) REFERENCES pages(id,version,page)
  ) STRICT;
  CREATE INDEX IF NOT EXISTS chunk_page ON chunks(id,version,page,strategy,start)`)
}

export function buildChunks(db:DatabaseSync,scope:Scope,strategy:Strategy) {
  initChunks(db)
  const add = db.prepare('INSERT INTO chunks VALUES(?,?,?,?,?,?,?,?,?)')
  const clear = db.prepare('DELETE FROM chunks WHERE id=? AND version=? AND page=? AND strategy=?')
  db.exec('BEGIN IMMEDIATE')
  try {
    const pages = readablePages(db,scope)
    for (const page of pages) {
      clear.run(page.id,page.version,page.page,strategy)
      for (const c of cut(page,strategy)) {
        add.run(c.key,c.id,c.version,c.page,strategy,c.start,c.end,c.path,c.text)
      }
    }
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

export function readableChunks(db:DatabaseSync,scope:Scope,strategy:Strategy,key?:string):Chunk[] {
  const select = db.prepare(`SELECT key,id,version,page,start,end,path,text FROM chunks
    WHERE id=? AND version=? AND page=? AND strategy=? AND (? IS NULL OR key=?) ORDER BY start`)
  const rows:Chunk[] = []
  for (const p of readablePages(db,scope)) {
    const parts = select.all(p.id,p.version,p.page,strategy,key??null,key??null) as Chunk[]
    for (const c of parts) {
      const text = p.body.slice(c.start,c.end)
      if (text !== c.text || c.end > p.body.length || c.key !== reference(p.id,p.version,p.page,strategy,c)) {
        throw Error('片段与原文不符')
      }
      rows.push({...c,text})
    }
  }
  return rows
}
