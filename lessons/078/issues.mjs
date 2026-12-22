import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { once } from 'node:events'
import rows from './tickets.json' with {type:'json'}

// 故障只能由创建实验库的父进程指定，查询方不能选择。
if(!process.send) throw Error('请由工单实验启动')
const [path,trial]=process.argv.slice(2)
const db=new DatabaseSync(path)
db.exec(`CREATE TABLE issues(
  seq INTEGER PRIMARY KEY,id TEXT UNIQUE NOT NULL,code TEXT NOT NULL,
  source TEXT NOT NULL,version INTEGER NOT NULL,note TEXT NOT NULL,visible INTEGER NOT NULL
) STRICT`)
const insert=db.prepare('INSERT INTO issues(id,code,source,version,note,visible) VALUES(?,?,?,?,?,?)')
for(const r of rows) insert.run(r.id,r.code,r.source,r.version,r.note,Number(r.visible))
if(trial==='unknown') insert.run('PAY-105','PARKED','E',1,'外部系统的新状态。',1)
const key=randomUUID()
const snapshots=new Map()
const all=db.prepare('SELECT seq,id,code,source,version,note FROM issues WHERE visible=1 AND seq<=? ORDER BY seq')
const top=()=>db.prepare('SELECT max(seq) n FROM issues').get().n
let injected=false
const server=createServer((req,res)=>{
  function send(status,body) {
    res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'})
    res.end(JSON.stringify(body))
  }
  if(req.headers.authorization!=='Bearer '+key) return send(403,{error:'无权访问'})
  if(req.method!=='GET') return send(405,{error:'只读'})
  const url=new URL(req.url,'http://127.0.0.1')
  if(url.pathname!=='/projects/PAY/tickets') return send(403,{error:'无权访问'})
  if([...url.searchParams.keys()].some(k=>k!=='cursor')) return send(400,{error:'参数错误'})
  const cursor=url.searchParams.get('cursor')
  if(cursor===null) {
    const watermark=top()
    const expected=all.all(watermark).map(r=>r.id)
    const next=randomUUID()
    snapshots.set(next,{watermark,expected,offset:0})
    return send(200,{watermark,expected,next})
  }
  const page=snapshots.get(cursor)
  snapshots.delete(cursor)
  if(!page) return send(400,{error:'游标失效'})
  const {watermark,expected,offset}=page
  // 本批只允许追加新单，旧行不可改。变更水位的反例故意读到更新的时点。
  const drift=trial==='drift'&&offset>0
  const boundary=drift?top():watermark
  const data=all.all(boundary)
  const batch=data.slice(offset,offset+2)
  const more=offset+2<data.length
  const next=more?randomUUID():null
  if(more) snapshots.set(next,{watermark,expected,offset:offset+1})
  if(trial==='gap'&&!more) batch.pop()
  if(trial==='conflict'&&offset>0) batch[0].code='HOLD'
  const body={watermark:boundary,next,rows:batch}
  if(!injected&&offset===0&&['append','drift'].includes(trial)) {
    insert.run('PAY-104','DONE','E',1,'本次开始后新增。',1)
    injected=true
  }
  if(trial==='timeout'&&!more&&!injected) {
    injected=true
    const timer=setTimeout(()=>send(200,body),2500)
    res.once('close',()=>clearTimeout(timer))
    return
  }
  send(200,body)
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
process.once('disconnect',()=>{
  server.close()
  server.closeAllConnections()
  db.close()
})
process.send({port:server.address().port,key})
