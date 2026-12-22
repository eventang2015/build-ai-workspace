import { Uncertain } from '../src/followup.ts'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { transaction } from '../src/snapshot.ts'

// 只由测试程序传入故障。接收端独立落账，工作台经回环 HTTP 访问。
export async function tickets(path,faults={}) {
  const db=new DatabaseSync(path)
  const key=randomUUID()
  const calls=[]
  let lose=faults.drop===true,unavailable=faults.unavailable===true
  const get=id=>db.prepare('SELECT * FROM followups WHERE operation=?').get(id)
  db.exec(`CREATE TABLE IF NOT EXISTS followups(
    operation TEXT PRIMARY KEY,target TEXT NOT NULL,title TEXT NOT NULL,
    ticket TEXT NOT NULL UNIQUE,receipt TEXT NOT NULL UNIQUE
  ) STRICT;`)
  const server=createServer(async(req,res)=>{
    const send=(status,value)=>{
      res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'})
      res.end(JSON.stringify(value))
    }
    if(req.headers.authorization!=='Bearer '+key) return send(403,{error:'拒绝'})
    const match=/^\/followups\/([a-f0-9-]{36})$/.exec(req.url)
    if(!match) return send(404,{error:'路径无效'})
    const operation=match[1]
    if(req.method==='GET') {
      if(unavailable) {
        unavailable=false
        calls.push({operation,method:'GET',status:503})
        return send(503,{error:'暂时不可查询'})
      }
      const row=get(operation)
      const status=row?200:404
      calls.push({operation,method:'GET',status})
      return send(status,row??{error:'无记录'})
    }
    if(req.method!=='POST') return send(405,{error:'方法无效'})
    let value
    try {
      let body=''
      req.setEncoding('utf8')
      for await(const part of req) {
        body+=part
        if(body.length>1024) return send(413,{error:'内容过长'})
      }
      value=JSON.parse(body)
    } catch {return send(400,{error:'格式无效'})}
    if(!value||Object.keys(value).sort().join()!=='target,title'||
      !['PAY','PAY-QA'].includes(value.target)||value.title!=='跟进 PAY-103 脱敏回调样本')
      return send(400,{error:'只允许固定练习参数'})
    const {target,title}=value
    try {
      const saved=transaction(db,()=>{
        const old=get(operation)
        if(old) return old.target===target&&old.title===title?old:null
        const n=db.prepare('SELECT count(*) n FROM followups').get().n+1
        db.prepare('INSERT INTO followups VALUES(?,?,?,?,?)').run(operation,target,title,target+'-F'+n,randomUUID())
        return get(operation)
      })
      if(!saved) return send(409,{error:'操作号与参数冲突'})
      if(lose) {
        lose=false
        calls.push({operation,method:'POST',status:'committed-without-response'})
        res.destroy()
        return
      }
      calls.push({operation,method:'POST',status:200})
      send(200,saved)
    } catch {send(500,{error:'未能确认提交结果'})}
  })
  server.listen(0,'127.0.0.1')
  try {await once(server,'listening')} catch(error) {db.close();throw error}
  const origin='http://127.0.0.1:'+server.address().port
  async function request(operation,body) {
    try {
      const res=await fetch(origin+'/followups/'+operation,{
        method:body?'POST':'GET',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
        signal:AbortSignal.timeout(3000),redirect:'error',body:body?JSON.stringify(body):undefined})
      if(!res.ok) throw new Uncertain('接收端 HTTP '+res.status)
      return await res.json()
    } catch(error) {
      if(error instanceof TypeError||error instanceof SyntaxError||error.name==='TimeoutError')
        throw new Uncertain('无法确认测试系统的响应',{cause:error})
      throw error
    }
  }
  return {request,calls,close:async()=>{
    const closed=once(server,'close')
    server.close()
    try {await closed} finally {db.close()}
  }}
}
