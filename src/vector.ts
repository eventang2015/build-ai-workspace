import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { getLoadablePath } from 'sqlite-vec'
import { initLibrary, type Scope } from './library.ts'
import { readableChunks } from './chunks.ts'
import { settings, fingerprint } from '../encoder/profile.ts'
export { settings, fingerprint }

const extensions:Record<string,string> = {
  'darwin-arm64':'193e480c50b59a55977d166f4aaf0e1bc8832d6963516e5950f39e4d2ce0b793',
  'darwin-x64':'d39d33d16d302d57440d9a9cdbe3cc095e8324aa96b979b5171f545a6346996d',
  'linux-arm64':'0b84cbd06418ca3040827deddd650539be05be0f657952426b926c8606217437',
  'linux-x64':'5923730861b86c707cca5602b5f91092f9e52a46706dbc6e269fd4bb9c4498e8',
  'win32-x64':'fcf98662a7ad9dce394b96a88f91032047823831b951c76636787c312a6476e6'
}
const hash = (data:string|Buffer) => createHash('sha256').update(data).digest('hex')
type Vector = {model:string,values:Float32Array}
type Encode = (text:string) => Promise<Vector>

export function openVectors(path:string) {
  const file = getLoadablePath()
  if (hash(readFileSync(file)) !== extensions[process.platform+'-'+process.arch]) throw Error('扩展摘要不符')
  const db = new DatabaseSync(path,{allowExtension:true})
  try {
    try { db.loadExtension(file) } finally { db.enableLoadExtension(false) }
    if (db.prepare('SELECT vec_version() AS v').get()?.v!=='v0.1.9') throw Error('扩展版本不符')
    initLibrary(db)
    db.exec(`CREATE TABLE IF NOT EXISTS embeddings (
      key TEXT PRIMARY KEY REFERENCES chunks(key) ON DELETE CASCADE,
      digest TEXT NOT NULL, model TEXT NOT NULL, dimensions INTEGER NOT NULL,
      value BLOB NOT NULL CHECK(length(value)=dimensions*4)
    ) STRICT`)
    return db
  } catch (e) {
    db.close()
    throw e
  }
}

export function blob({model,values:vector}:Vector) {
  if (model!==fingerprint) throw Error('向量模型不符')
  if (!(vector instanceof Float32Array) || vector.length!==settings.dimensions) throw Error('向量维度不符')
  const length = Math.hypot(...vector)
  if (!Number.isFinite(length) || Math.abs(length-1)>1e-4) throw Error('需要归一化的有限向量')
  return Buffer.from(vector.buffer,vector.byteOffset,vector.byteLength)
}

export async function embedScope(db:DatabaseSync,scope:Scope,encode:Encode) {
  const docs = readableChunks(db,scope,settings.strategy)
  const rows:{key:string,digest:string,value:Buffer}[] = []
  for (const doc of docs) rows.push({key:doc.key,digest:hash(doc.text),value:blob(await encode(doc.text))})
  db.exec('BEGIN IMMEDIATE')
  try {
    const current = readableChunks(db,scope,settings.strategy)
    if (current.length!==rows.length || current.some((d,i) =>
      d.key!==rows[i].key || hash(d.text)!==rows[i].digest)) throw Error('建库期间来源变化')
    const upsert = db.prepare(`INSERT INTO embeddings(key,digest,model,dimensions,value) VALUES(?,?,?,?,?)
      ON CONFLICT(key) DO UPDATE SET digest=excluded.digest,model=excluded.model,
      dimensions=excluded.dimensions,value=excluded.value`)
    for (const row of rows) upsert.run(row.key,row.digest,fingerprint,settings.dimensions,row.value)
    db.exec('COMMIT')
    return rows.length
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

export function nearest(db:DatabaseSync,scope:Scope,vector:Vector,k:number) {
  if (!Number.isSafeInteger(k) || k<1) throw Error('候选数量无效')
  const query = blob(vector)
  const docs = readableChunks(db,scope,settings.strategy)
  const visible = new Map(docs.map(d => [d.key,d]))
  const keys = JSON.stringify([...visible.keys()])
  const meta = db.prepare(`SELECT key,digest,model,dimensions FROM embeddings
    WHERE key IN (SELECT value FROM json_each(?))`).all(keys)
  if (meta.length!==visible.size || meta.some(row => row.model!==fingerprint ||
      row.dimensions!==settings.dimensions || row.digest!==hash(visible.get(String(row.key))!.text))) {
    throw Error('缺少向量或模型、维度、正文不符，请重建索引')
  }
  const hits = db.prepare(`SELECT key,vec_distance_cosine(value,?) AS distance
    FROM embeddings WHERE key IN (SELECT value FROM json_each(?))
    ORDER BY distance,key LIMIT ?`).all(query,keys,k)
  return hits.map(row => {
    if (typeof row.distance!=='number' || !Number.isFinite(row.distance)) throw Error('向量距离无效')
    return {chunk:visible.get(String(row.key))!,distance:row.distance}
  })
}
