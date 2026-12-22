import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { getDocument } from 'unpdf/pdfjs'

export type Source = { id:string, version:number, file:string, project:string, audience:string }
export type Scope = Pick<Source,'project'|'audience'> & {ids?:readonly string[]}
export type Page = Source & {page:number,body:string,hash:string}
export const team = {project:'PAY',audience:'team'}

export function openLibrary(path:string) {
  return initLibrary(new DatabaseSync(path))
}

export function initLibrary(db:DatabaseSync) {
  db.exec(`PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS sources (
      id TEXT PRIMARY KEY, project TEXT NOT NULL, audience TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1))
    ) STRICT;
    CREATE TABLE IF NOT EXISTS staged (
      id TEXT PRIMARY KEY REFERENCES sources(id), token TEXT NOT NULL, base INTEGER NOT NULL,
      file TEXT NOT NULL, bytes BLOB NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('add','rename','correct'))
    ) STRICT;
    CREATE TABLE IF NOT EXISTS versions (
      id TEXT NOT NULL REFERENCES sources(id), version INTEGER NOT NULL CHECK(version > 0),
      file TEXT NOT NULL, hash TEXT NOT NULL, PRIMARY KEY(id,version)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS pages (
      id TEXT NOT NULL, version INTEGER NOT NULL, page INTEGER NOT NULL CHECK(page > 0),
      status TEXT NOT NULL CHECK(status IN ('ready','pending')), body TEXT NOT NULL,
      PRIMARY KEY(id,version,page), FOREIGN KEY(id,version) REFERENCES versions(id,version)
    ) STRICT;`)
  return db
}

export async function parseSource(source:Source,bytes:Uint8Array) {
  const hash = createHash('sha256').update(bytes).digest('hex')
  let pages:string[]
  if (source.file.endsWith('.md')) pages = new TextDecoder('utf-8',{fatal:true}).decode(bytes).split(/^<!-- page -->\r?\n/gm)
  else if (source.file.endsWith('.pdf')) {
    const task = getDocument({data:new Uint8Array(bytes),useSystemFonts:true})
    pages = []
    try {
      const doc = await task.promise
      for (let i=1; i<=doc.numPages; i++) {
        const page = await doc.getPage(i)
        const content = await page.getTextContent()
        const pieces:string[] = []
        for (const item of content.items) {
          if ('str' in item) pieces.push(item.str + (item.hasEOL ? '\n' : ''))
        }
        pages.push(pieces.join(''))
      }
    } finally { await task.destroy() }
  } else throw Error('仅接收 Markdown 或 PDF')
  if (!pages.length) throw Error('文件没有页面')
  return {source,hash,pages}
}

export function saveSources(db:DatabaseSync,records:Awaited<ReturnType<typeof parseSource>>[]) {
  const add = db.prepare('INSERT INTO sources(id,project,audience) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING')
  const meta = db.prepare('SELECT project,audience FROM sources WHERE id=?')
  const previous = db.prepare('SELECT file,hash FROM versions WHERE id=? AND version=?')
  const insert = db.prepare('INSERT INTO versions(id,version,file,hash) VALUES(?,?,?,?)')
  const page = db.prepare('INSERT INTO pages(id,version,page,status,body) VALUES(?,?,?,?,?)')
  db.exec('BEGIN IMMEDIATE')
  try {
    for (const {source,hash,pages} of records) {
      const {id,project,audience,version,file} = source
      if (![id,project,audience,file].every(s => typeof s === 'string' && s.trim()) ||
          !Number.isSafeInteger(version) || version < 1) throw Error('来源信息无效')
      add.run(id,project,audience)
      const row = meta.get(id)!
      if (row.project !== project || row.audience !== audience) throw Error('来源归属冲突 ' + id)
      const existing = previous.get(id,version)
      if (existing) {
        if (existing.hash !== hash || existing.file !== file) throw Error('同版本内容冲突 ' + id)
        continue
      }
      insert.run(id,version,file,hash)
      pages.forEach((text,i) => page.run(id,version,i+1,text.trim() ? 'ready' : 'pending',text))
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export async function importSamples(db:DatabaseSync,sources:Source[]) {
  const records = []
  for (const source of sources) {
    if (!/^[A-Za-z0-9_-]+\.(md|pdf)$/.test(source.file)) throw Error('样本文件名无效')
    const bytes = readFileSync(new URL('../lessons/028/samples/' + source.file,import.meta.url))
    records.push(await parseSource(source,bytes))
  }
  saveSources(db,records)
}

export function readablePages(db:DatabaseSync,scope:Scope):Page[] {
  const ids=scope.ids?JSON.stringify(scope.ids):null
  return db.prepare(`SELECT s.id,s.project,s.audience,v.version,v.file,v.hash,p.page,p.body
    FROM sources s JOIN versions v ON v.id=s.id JOIN pages p ON p.id=v.id AND p.version=v.version
    WHERE s.project=? AND s.audience=? AND s.active=1
      AND (? IS NULL OR s.id IN (SELECT value FROM json_each(?))) AND p.status='ready'
      AND NOT EXISTS (SELECT 1 FROM staged t WHERE t.id=s.id AND t.kind='correct')
      AND v.version=(SELECT max(version) FROM versions WHERE id=s.id)
    ORDER BY s.id,p.page`).all(scope.project,scope.audience,ids,ids) as Page[]
}
