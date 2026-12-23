import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { member,sessionDigest } from './team.ts'
import { transaction } from './snapshot.ts'
import { InvalidRequest,ReportDenied } from './errors.ts'
import { openEdition } from './editions.ts'
import { requireAccess } from './access.ts'

// 每家企业各有一份数据库。先用粗粒度版本，让任何相关变化都使旧下载失效。
export function initDownloads(db:DatabaseSync) {
  transaction(db,()=>{
    const existing=db.prepare("SELECT 1 FROM sqlite_schema WHERE name='permission_clock'").get()
    db.exec(`CREATE TABLE IF NOT EXISTS permission_clock(
      id INTEGER PRIMARY KEY CHECK(id=1),revision INTEGER NOT NULL CHECK(revision>=1)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS download_requests(
      session TEXT,request TEXT,task TEXT NOT NULL,digest TEXT NOT NULL,revision INTEGER NOT NULL,
      PRIMARY KEY(session,request)
    ) STRICT;`)
    if(!existing) db.exec('INSERT INTO permission_clock VALUES(1,1)')
    policyVersion(db)
    for(const table of ['memberships','project_rights','document_rules','document_level','evidence_access','export_rights'])
      for(const op of ['INSERT','UPDATE','DELETE'])
        db.exec('CREATE TRIGGER IF NOT EXISTS revision_'+table+'_'+op+' AFTER '+op+' ON '+table+
          ' BEGIN UPDATE permission_clock SET revision=revision+1 WHERE id=1; END;')
  })
}

export function policyVersion(db:DatabaseSync) {
  const rev=db.prepare('SELECT revision FROM permission_clock WHERE id=1').get()?.revision
  if(typeof rev!=='number'||!Number.isSafeInteger(rev)) throw new ReportDenied()
  return rev
}

type Ticket={task:string,version:number,digest:string,revision:number,session:string,request:string}
export function downloads(db:DatabaseSync) {
  const cache=new Map<string,{revision:number,digest:string}>()
  let hits=0,stale=0

  function check(token:string,task:string,version:number) {
    const {user}=member(db,token,'PAY')
    const revision=policyVersion(db)
    const key=JSON.stringify([user,task,version])
    const hint=cache.get(key)
    if(hint) {
      hits++
      if(hint.revision!==revision) stale++
      else return hint
    }
    requireAccess(db,user,task,version,'export')
    const {digest}=openEdition(db,token,task,version,true)
    const item={revision,digest}
    if(cache.size>=128&&!hint) cache.delete(cache.keys().next().value!)
    cache.set(key,item)
    return item
  }

  function begin(token:string,task:string,key?:string,version=4):Ticket {
    const request=key??randomUUID()
    if(!/^[a-zA-Z0-9_-]{1,80}$/.test(request)) throw new InvalidRequest('下载编号格式错误')
    return transaction(db,()=>{
      const session=sessionDigest(token)
      const {revision,digest}=check(token,task,version)
      const prior=db.prepare('SELECT task,digest,revision FROM download_requests WHERE session=? AND request=?')
        .get(session,request)
      if(prior) {
        if(task!==prior.task||digest!==prior.digest||revision!==prior.revision) throw new ReportDenied()
      } else db.prepare('INSERT INTO download_requests VALUES(?,?,?,?,?)').run(session,request,task,digest,revision)
      return {task,version,digest,revision,session,request}
    })
  }

  function send(token:string,ticket:Ticket,write:()=>void) {
    transaction(db,()=>{
      if(sessionDigest(token)!==ticket.session||policyVersion(db)!==ticket.revision) throw new ReportDenied()
      const current=openEdition(db,token,ticket.task,ticket.version,true)
      if(current.digest!==ticket.digest) throw new ReportDenied()
      // 在同一写锁内同步交给响应对象。不要在检查和交付之间等待。
      write()
    })
  }

  return {begin,send,stats:()=>({hits,stale,size:cache.size}),flush:()=>cache.clear()}
}
