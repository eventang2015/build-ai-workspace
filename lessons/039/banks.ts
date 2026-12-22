import { createHash } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { initPreferences, type Subject } from '../../src/preferences.ts'
import { formatSession, formatState } from '../../src/format.ts'
import { locate } from '../../src/indexed.ts'
import { prepareRankCorpus, expected, current } from '../033/sample.ts'
import { readableChunks } from '../../src/chunks.ts'
import { team } from '../../src/library.ts'
import { fingerprint, blob } from '../../src/vector.ts'
import { revoke, type Encode } from '../../src/revisions.ts'
import { lin, confirm } from '../038/sample.ts'
import sample from './events.json' with {type:'json'}

export {sample}
export const version=createHash('sha256').update(JSON.stringify(sample)).digest('hex')
type Query=typeof sample.queries[number]
type Row={id:string,ref:string,distance:number}
export function granted(scope:Subject,bank:string) {
  return scope.project==='PAY' && (scope.user==='林' && bank==='personal' ||
    ['林','陈'].includes(scope.user) && bank==='project')
}

// 共享一条宿主入口。未授权时，连读取回调都不执行。
export async function authorized<T>(scope:Subject,bank:string,read:()=>Promise<T>) {
  if (!granted(scope,bank)) throw Error('拒绝访问记忆库')
  return read()
}

export async function setup(db:DatabaseSync,encode:Encode) {
  initPreferences(db)
  await prepareRankCorpus(db)
  const preference=confirm(db,lin,'摘要')
  db.exec(`CREATE TABLE bank_items(
    id TEXT PRIMARY KEY, bank TEXT NOT NULL, ref TEXT NOT NULL, model TEXT NOT NULL,
    input TEXT NOT NULL, value BLOB NOT NULL CHECK(length(value)=2048)
  ) STRICT;
  CREATE INDEX bank_by_name ON bank_items(bank);`)
  for (const event of sample.events) {
    const personal=event.bank==='personal'
    if (!personal && locate(db,event.source)?.text!==event.text) throw Error('样本与原文不符')
    if (personal && event.text!=='林在 PAY 的周报偏好是只写简短摘要。') throw Error('偏好与样本不符')
    const ref=personal?preference:event.source
    db.prepare('INSERT INTO bank_items VALUES(?,?,?,?,?,?)')
      .run(event.id,event.bank,ref,fingerprint,version,blob(await encode(event.text)))
  }
}

// 只在已获准的单个库里比较原始次序，过期的可读历史用于暴露冲突。
export async function queryBank(db:DatabaseSync,scope:Subject,q:Query,encode:Encode) {
  return authorized(scope,q.bank,async()=>{
    const vec=blob(await encode(q.text))
    const entries=db.prepare('SELECT id,ref,model,input FROM bank_items WHERE bank=?').all(q.bank)
    const readable=[]
    for (const item of entries) {
      if (item.model!==fingerprint || item.input!==version) throw Error('向量或输入版本不符')
      if (q.bank==='personal' ? formatState(db,scope).id===item.ref : locate(db,String(item.ref))) {
        readable.push(item.id)
      }
    }
    return db.prepare(`SELECT id,ref,vec_distance_cosine(value,?) AS distance FROM bank_items
      WHERE bank=? AND id IN (SELECT value FROM json_each(?)) ORDER BY distance,id`)
      .all(vec,q.bank,JSON.stringify(readable)) as Row[]
  })
}

export function adopt(db:DatabaseSync,scope:Subject,bank:string,ids:string[]) {
  if (!granted(scope,bank)) throw Error('拒绝访问记忆库')
  return [...new Set(ids)].map(id=>{
    const event=sample.events.find(e=>e.id===id && e.bank===bank)
    const record=db.prepare('SELECT ref,input FROM bank_items WHERE bank=? AND id=?').get(bank,id)
    const reject=(reason:string)=>({id,reason,accepted:false})
    if (!event || !record || record.input!==version) return reject('缺少匹配事件')
    if (bank==='personal') {
      const pref=formatState(db,scope)
      if (record.ref!==pref.id || pref.detail!=='摘要') return reject('偏好已失效')
      return {id,reason:'本人确认',accepted:true,value:pref.detail}
    }
    const doc=readableChunks(db,team,'line',event.source)[0]
    if (!doc || record.ref!==event.source || doc.text!==event.text) return reject('无法核实原文')
    if (!current(doc) || doc.key!==expected) return reject('历史记录，不能决定现行约定')
    return {id,reason:'现行纪要',accepted:true,value:doc.text,source:doc.key}
  })
}

export function withdraw(db:DatabaseSync) {
  revoke(db,'MIN')
  const s=formatSession(db,lin)
  s.requestForget()
  s.decide(true)
  // 本次隔离实验仅有一名个人库所有者。旧编号在宿主复核时必须失效。
  db.prepare("DELETE FROM bank_items WHERE id='P1' AND bank='personal'").run()
}
