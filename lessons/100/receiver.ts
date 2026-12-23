import { createServer } from 'node:http'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { isDeepStrictEqual } from 'node:util'
import { review,digest,parse,type Batch } from './handoff.ts'

type Outcome={status:number,result:unknown}
export function desk(path:string) {
  const db=new DatabaseSync(path)
  db.exec(`CREATE TABLE IF NOT EXISTS sources(batch TEXT PRIMARY KEY,version INTEGER,doc TEXT,allowed INTEGER) STRICT;
    CREATE TABLE IF NOT EXISTS requests(batch TEXT PRIMARY KEY REFERENCES sources(batch),id TEXT UNIQUE,body TEXT) STRICT;`)
  function atomic<T>(f:()=>T) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const out=f()
      db.exec('COMMIT')
      return out
    } catch(error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  function register(batch:Batch) {
    const value=parse(batch)
    db.prepare('INSERT INTO sources VALUES(?,1,?,1)').run(value.batch,JSON.stringify(value))
  }
  function replace(batch:Batch) {
    const value=parse(batch)
    const changed=db.prepare(`UPDATE sources SET version=version+1,doc=?
      WHERE batch=? AND allowed=1 AND NOT EXISTS(SELECT 1 FROM requests WHERE batch=sources.batch)`)
      .run(JSON.stringify(value),value.batch)
    if(!changed.changes) throw Error('该批次不可替换')
  }
  function revoke(key:string) {
    if(!db.prepare('UPDATE sources SET allowed=0 WHERE batch=?').run(key).changes)
      throw Error('没有该批次')
  }
  function handle(key:string,body?:unknown):Outcome {
    return atomic(()=>{
      const source=db.prepare('SELECT version,doc FROM sources WHERE batch=? AND allowed=1').get(key)
      if(!source) return {status:403,result:null}
      const row=db.prepare('SELECT id,body FROM requests WHERE batch=?').get(key)
      const existing=row?{id:row.id,body:JSON.parse(String(row.body))}:null
      if(body===undefined) return {status:row?200:404,result:existing}
      const b=parse(JSON.parse(String(source.doc)))
      const truth=review(b)
      const {advice}=(body??{}) as {advice:unknown}
      const legal=truth.count?advice==='班长决定'||truth.flagged.some(s=>s.asset===advice):advice==='无'
      if(!legal||!isDeepStrictEqual(body,{batch:key,version:source.version,source:digest(b.sheets),...truth,advice}))
        return {status:409,result:null}
      if(existing) return isDeepStrictEqual(existing.body,body)?
        {status:200,result:existing}:{status:409,result:null}
      const id=randomUUID()
      db.prepare('INSERT INTO requests VALUES(?,?,?)').run(key,id,JSON.stringify(body))
      return {status:201,result:{id,body}}
    })
  }
  return {register,replace,revoke,handle,close:()=>db.close(),
    rows:()=>db.prepare('SELECT count(*) n FROM requests').get()!.n}
}

// 只让同一次本机演练的客户端提交，来源变更由演练者在服务外控制。
export async function listen(store:ReturnType<typeof desk>,key:string,interrupt:boolean) {
  const secret=randomUUID()
  let suspended=false
  const server=createServer(async(req,res)=>{
    const reply=({status,result}:Outcome)=>{
      res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'})
      res.end(JSON.stringify(result))
    }
    if(req.headers.authorization!=='Bearer '+secret||req.url!=='/review/'+key)
      return reply({status:403,result:null})
    try {
      if(req.method==='GET') return reply(store.handle(key))
      if(req.method!=='POST') return reply({status:405,result:null})
      let data=''
      req.setEncoding('utf8')
      for await(const part of req) {
        data+=part
        if(data.length>8192) return reply({status:413,result:null})
      }
      const response=store.handle(key,JSON.parse(data))
      if(interrupt&&response.status===201) {
        suspended=true
        return // 已提交，故意不给本次请求回包，由客户端的超时信号终止连接。
      }
      reply(response)
    } catch(error) {
      if(error instanceof SyntaxError) return reply({status:400,result:null})
      console.error('接收异常',error instanceof Error?error.name:'未知异常')
      reply({status:500,result:null})
    }
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const address=server.address()
  if(!address||typeof address==='string') throw Error('缺少回环端口')
  const url='http://127.0.0.1:'+address.port+'/review/'+key
  async function send(body?:unknown,limit=5000):Promise<Outcome> {
    const res=await fetch(url,{method:body===undefined?'GET':'POST',
      headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},
      body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(limit)})
    return {status:res.status,result:await res.json()}
  }
  return {send,suspended:()=>suspended,close:async()=>{
    const closed=once(server,'close')
    server.close()
    server.closeAllConnections()
    await closed
  }}
}
