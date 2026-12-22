import { createServer } from 'node:http'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { transaction } from '../src/snapshot.ts'

// 两个实例各有自己的库和端口。资源只记编号和摘要，不复制周报正文。
async function resource(path,kind) {
  const db=new DatabaseSync(path)
  const secret=randomUUID()
  db.exec(`CREATE TABLE IF NOT EXISTS resources(
    id TEXT PRIMARY KEY,digest TEXT NOT NULL,revision INTEGER NOT NULL,
    receipt TEXT,correction TEXT
  ) STRICT;
  CREATE TABLE IF NOT EXISTS operations(
    id TEXT,action TEXT,PRIMARY KEY(id,action)
  ) STRICT;`)
  function inspect(id) {
    const row=db.prepare('SELECT * FROM resources WHERE id=?').get(id)
    if(!row) return null
    const steps=db.prepare('SELECT action FROM operations WHERE id=? ORDER BY rowid').all(id)
    return {...row,steps:steps.map(s=>s.action)}
  }
  function apply(id,action,digest) {
    return transaction(db,()=>{
      const old=inspect(id)
      if(old&&old.digest!==digest) return null
      if(action==='cancel') {
        if(old?.revision!==2) {
          // 取消已发送的通知时保留原回执，另登记一张更正回执。
          const correction=kind==='notice'&&old?.receipt?randomUUID():null
          db.prepare(`INSERT INTO resources VALUES(?,?,2,NULL,?) ON CONFLICT(id)
            DO UPDATE SET revision=2,correction=excluded.correction`).run(id,digest,correction)
        }
      } else if(old?.revision===2) return null
      else if(action==='try') {
        if(!old) db.prepare('INSERT INTO resources VALUES(?,?,0,NULL,NULL)').run(id,digest)
      } else if(action==='confirm') {
        if(!old) return null
        if(old.revision===0) db.prepare('UPDATE resources SET revision=1,receipt=? WHERE id=?').run(randomUUID(),id)
      } else if(action==='direct') {
        if(old&&old.revision!==1) return null
        if(!old) db.prepare('INSERT INTO resources VALUES(?,?,1,?,NULL)').run(id,digest,randomUUID())
      } else return null
      db.prepare('INSERT INTO operations VALUES(?,?) ON CONFLICT DO NOTHING').run(id,action)
      return inspect(id)
    })
  }
  const server=createServer((req,res)=>{
    function send(status,data) {
      res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'})
      res.end(JSON.stringify(data))
    }
    if(req.headers.authorization!=='Bearer '+secret) return send(403,{})
    const match=/^\/items\/([a-f0-9-]{36})(?:\/(try|confirm|direct|cancel))?$/.exec(req.url)
    if(!match) return send(404,{})
    const [,id,action]=match
    try {
      if(req.method==='GET'&&!action) return send(200,inspect(id))
      const digest=req.headers['x-report-digest']
      if(req.method!=='POST'||!action||typeof digest!=='string'||!/^[a-f0-9]{64}$/.test(digest))
        return send(400,{})
      const value=apply(id,action,digest)
      return send(value?200:409,value)
    } catch {send(500,{error:'测试资源处理失败'})}
  })
  server.listen(0,'127.0.0.1')
  try {await once(server,'listening')} catch(e) {db.close();throw e}
  const base='http://127.0.0.1:'+server.address().port+'/items/'
  async function call({id,digest},action) {
    const response=await fetch(base+id+(action?'/'+action:''),{
      method:action?'POST':'GET',signal:AbortSignal.timeout(5000),redirect:'error',
      headers:{Authorization:'Bearer '+secret,'X-Report-Digest':digest}})
    if(!response.ok) throw Error(kind+' '+response.status)
    const value=await response.json()
    if(value&&(value.id!==id||value.digest!==digest)) throw Error('资源与周报不符')
    return value
  }
  return {call,close:async()=>{
    const closed=once(server,'close')
    server.close()
    try {await closed} finally {db.close()}
  }}
}

export async function ports(file) {
  const path=kind=>file===':memory:'?file:file+'.'+kind+'.sqlite'
  const grant=await resource(path('permission'),'permission')
  try {
    const notice=await resource(path('notice'),'notice')
    return {
      grant:grant.call,notice:notice.call,
      close:()=>Promise.all([grant.close(),notice.close()])
    }
  } catch(error) {await grant.close();throw error}
}
