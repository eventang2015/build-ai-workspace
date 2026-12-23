import { DatabaseSync,backup } from 'node:sqlite'
import { join } from 'node:path'
import { readFileSync,writeFileSync,mkdirSync,copyFileSync,constants } from 'node:fs'
import assert from 'node:assert/strict'
import { digest,migrate,reconcile,version } from '../../src/restore.ts'
import { embedScope,openVectors,fingerprint } from '../../src/vector.ts'
import { team } from '../../src/library.ts'

const name='north.sqlite'
const files=['','.tickets.sqlite','.notice.sqlite','.permission.sqlite','.notifications.sqlite'].map(end=>name+end)
const bytes=path=>readFileSync(path)
const json=value=>JSON.stringify(value,null,2)
const check=db=>{
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
}
function attachments(db) {
  return db.prepare('SELECT id,version,file,hash,bytes FROM document_inbox ORDER BY id').all()
    .map(({bytes,...r},i)=>{
      assert.equal(digest(bytes),r.hash)
      return {bytes,meta:{...r,object:'source-'+i+'.bin'}}
    })
}
export function claims(db) {
  const query=sql=>db.prepare(sql).all().map(r=>({...r}))
  return {
    drafts:query('SELECT task,body FROM drafts ORDER BY task').map(r=>({task:r.task,hash:digest(r.body)})),
    reports:query('SELECT task,version,payload,digest FROM editions ORDER BY task,version').map(({payload,...row})=>{
      assert.equal(digest(payload),row.digest)
      return row
    }),
    assignments:query('SELECT a.id,a.assignee,c.task,c.version FROM assignments a JOIN comments c ON c.id=a.comment ORDER BY a.id'),
    receipts:query(`SELECT d.id,d.task,d.version,d.digest,p.id approval,p.actor,o.receipt
      FROM deliveries d JOIN delivery_approval b ON b.delivery=d.id JOIN approvals p ON b.approval=p.id
      JOIN delivery_outbox o ON o.delivery=d.id AND o.revision=1 ORDER BY d.id`),
    inbox:query('SELECT delivery,user FROM inbox ORDER BY delivery,user')
  }
}

// 只处理本课脚本创建的、写入已停止的五个库。目录必须是新建的。
export async function pack(from,to,model) {
  mkdirSync(to)
  const manifest={schema:0,model,encoder:fingerprint,databases:[]}
  for(const file of files) {
    const src=new DatabaseSync(join(from,file),{readOnly:true})
    const path=join(to,file)
    try {await backup(src,path)}
    finally {src.close()}
    const db=new DatabaseSync(path)
    try {
      if(file===name) {
        assert.equal(version(db),0)
        db.exec('DELETE FROM sessions; DELETE FROM credentials; DELETE FROM embeddings; VACUUM;')
        manifest.claims=claims(db)
        manifest.attachments=attachments(db).map(({meta,bytes})=>{
          writeFileSync(join(to,meta.object),bytes,{flag:'wx'})
          return meta
        })
      }
      check(db)
    } finally {db.close()}
    manifest.databases.push({file,hash:digest(bytes(path))})
  }
  writeFileSync(join(to,'manifest.json'),json(manifest),{flag:'wx'})
  return digest(json(manifest))
}

export async function recover(from,to,expected,model,record,head,encode) {
  const raw=bytes(join(from,'manifest.json'))
  if(digest(raw)!==expected) throw Error('清单不匹配')
  const manifest=JSON.parse(raw.toString('utf8'))
  if(manifest.schema!==0||model!==manifest.model||manifest.encoder!==fingerprint)
    throw Error('恢复环境不匹配')
  if(!record||!head||digest(record)!==head) throw Error('无法确认最新授权')
  assert.deepEqual(manifest.databases.map(r=>r.file),files)
  mkdirSync(to)
  for(const {file,hash} of manifest.databases) {
    const out=join(to,file)
    copyFileSync(join(from,file),out,constants.COPYFILE_EXCL)
    if(digest(bytes(out))!==hash) throw Error('数据库摘要不匹配')
    const db=new DatabaseSync(out,{readOnly:true})
    try {check(db)} finally {db.close()}
  }
  const db=openVectors(join(to,name))
  try {
    assert.equal(version(db),manifest.schema)
    assert.deepEqual(claims(db),manifest.claims)
    const attachmentsNow=attachments(db)
    assert.deepEqual(attachmentsNow.map(r=>r.meta),manifest.attachments)
    for(const {meta} of attachmentsNow) {
      const out=join(to,meta.object)
      copyFileSync(join(from,meta.object),out,constants.COPYFILE_EXCL)
      if(digest(bytes(out))!==meta.hash) throw Error('附件摘要不一致')
    }
    const revoked=reconcile(db,record,head)
    const first=migrate(db)
    const retry=migrate(db)
    const rows=()=>db.prepare('SELECT count(*) n FROM embeddings').get().n
    assert.equal(rows(),0)
    const vectors=await embedScope(db,team,encode)
    assert.ok(vectors>0&&rows()===vectors)
    assert.deepEqual(claims(db),manifest.claims)
    check(db)
    return {revoked,first,retry,vectors,files:files.length,attachments:attachmentsNow.length,
      claims:manifest.claims}
  } finally {db.close()}
}
