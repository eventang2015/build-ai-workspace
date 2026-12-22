import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { parseSource, saveSources, team } from './library.ts'
import { buildChunks, readableChunks } from './chunks.ts'
import { embedScope, fingerprint, openVectors, settings } from './vector.ts'

export type Encode = Parameters<typeof embedScope>[2]
type Change = 'add'|'rename'|'correct'
type Job = {id:string,token:string,base:number,file:string,bytes:Uint8Array,kind:Change}

function write<T>(db:DatabaseSync,run:()=>T) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = run()
    db.exec('COMMIT')
    return result
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

function latest(db:DatabaseSync,id:string) {
  const row = db.prepare(`SELECT active,project,audience,
    (SELECT max(version) FROM versions WHERE id=s.id) AS version
    FROM sources s WHERE id=?`).get(id)
  if (!row || row.active!==1 || row.project!==team.project || row.audience!==team.audience) {
    throw Error('来源不可用')
  }
  return Number(row.version ?? 0)
}

export function stage(db:DatabaseSync,id:string,kind:Change,file:string,bytes:Uint8Array) {
  if (!/^[A-Z][A-Z0-9_-]{0,31}$/.test(id) || !/^[a-zA-Z0-9_-]+\.(md|pdf)$/.test(file)) {
    throw Error('请检查编号和文件名')
  }
  write(db,()=>{
    if (kind==='add') {
      db.prepare('INSERT INTO sources(id,project,audience) VALUES(?,?,?)').run(id,team.project,team.audience)
    }
    const base = latest(db,id)
    if (!base && kind!=='add') throw Error('尚无可更新版本')
    db.prepare('INSERT INTO staged(id,token,base,file,bytes,kind) VALUES(?,?,?,?,?,?)')
      .run(id,randomUUID(),base,file,bytes,kind)
  })
}

export function revoke(db:DatabaseSync,id:string) {
  write(db,()=>{
    latest(db,id)
    db.prepare('UPDATE sources SET active=0 WHERE id=?').run(id)
    db.prepare('DELETE FROM staged WHERE id=?').run(id)
  })
}

export async function publish(db:DatabaseSync,id:string,encode:Encode) {
  const job = db.prepare('SELECT * FROM staged WHERE id=?').get(id) as Job|undefined
  if (!job || latest(db,id)!==job.base) throw Error('没有匹配的待发布版本')
  const version = job.base+1
  const record = await parseSource({...team,id,version,file:job.file},job.bytes)
  if (record.pages.some(p=>!p.trim())) throw Error('尚有空白页')
  if (job.kind==='rename') {
    const old = db.prepare('SELECT hash,file FROM versions WHERE id=? AND version=?').get(id,job.base)
    if (old?.hash!==record.hash || old.file===job.file) throw Error('更名应保留原文件字节并更换文件名')
  }

  // 只在隔离库构建变动的档案。等待模型时不占工作库写锁。
  const temp = openVectors(':memory:')
  try {
    saveSources(temp,[record])
    buildChunks(temp,team,'line')
    const count = await embedScope(temp,team,encode)
    const docs = readableChunks(temp,team,'line')
    if (!count || count!==docs.length) throw Error('索引不完整')
    const vector = temp.prepare('SELECT digest,value FROM embeddings WHERE key=?')
    return write(db,()=>{
      if (latest(db,id)!==job.base ||
          db.prepare('SELECT token FROM staged WHERE id=?').get(id)?.token!==job.token) {
        throw Error('构建期间任务已失效')
      }
      db.prepare('INSERT INTO versions(id,version,file,hash) VALUES(?,?,?,?)')
        .run(id,version,job.file,record.hash)
      const page = db.prepare("INSERT INTO pages(id,version,page,status,body) VALUES(?,?,?,'ready',?)")
      record.pages.forEach((text,i)=>page.run(id,version,i+1,text))
      const chunk = db.prepare('INSERT INTO chunks VALUES(?,?,?,?,?,?,?,?,?)')
      const add = db.prepare('INSERT INTO embeddings(key,digest,model,dimensions,value) VALUES(?,?,?,?,?)')
      for (const d of docs) {
        chunk.run(d.key,id,version,d.page,'line',d.start,d.end,d.path,d.text)
        const row = vector.get(d.key)!
        add.run(d.key,row.digest,fingerprint,settings.dimensions,row.value)
      }
      db.prepare('DELETE FROM staged WHERE id=?').run(id)
      return {id,version,count}
    })
  } finally { temp.close() }
}
