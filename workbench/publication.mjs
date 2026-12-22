import { randomUUID } from 'node:crypto'
import { inspect,receive } from '../src/sharing.ts'
import { withdrawLink } from '../src/outbox.ts'
import { transaction } from '../src/snapshot.ts'
import { member } from '../src/team.ts'
import { InvalidRequest,ReportDenied } from '../src/errors.ts'
import { exportWord } from './word.mjs'
import { ports } from './publication-ports.mjs'

export async function publisher(db,path,policy) {
  db.exec(`CREATE TABLE IF NOT EXISTS publications(
    id TEXT PRIMARY KEY,delivery TEXT NOT NULL REFERENCES deliveries(id),digest TEXT NOT NULL,
    mode TEXT NOT NULL,trial INTEGER NOT NULL,stopped INTEGER NOT NULL DEFAULT 0
  ) STRICT;
  CREATE UNIQUE INDEX IF NOT EXISTS single_publication ON publications(delivery) WHERE trial=0;`)
  const remote=await ports(path)
  function info(delivery) {
    const r=db.prepare(`SELECT d.task,d.version,d.digest,t.user,l.revision FROM deliveries d
      JOIN tasks_weekly t ON t.id=d.task JOIN delivery_links l ON l.delivery=d.id WHERE d.id=?`).get(delivery)
    if(!r||r.version!==4) throw new ReportDenied()
    return r
  }
  function owned(token,delivery) {
    const r=info(delivery)
    if(member(db,token,'PAY').user!==r.user) throw new ReportDenied()
    return r
  }
  function permit(token,item) {
    const r=owned(token,item.delivery)
    const approval=inspect(db,token,r.task,4)
    if(r.revision!==1||!approval.approval||approval.action!=='confirm'||approval.digest!==item.digest||
       approval.receipt!==item.delivery||
       !db.prepare('SELECT 1 FROM publications WHERE id=? AND stopped=0').get(item.id)) throw new ReportDenied()
    return r
  }
  function register(token,delivery,digest,trial) {
    return transaction(db,()=>{
      const original=owned(token,delivery)
      if(original.digest!==digest) throw new ReportDenied()
      const id=randomUUID()
      db.prepare('INSERT INTO publications VALUES(?,?,?,?,?,0) ON CONFLICT DO NOTHING')
        .run(id,delivery,digest,trial??'hybrid',trial?1:0)
      const item=trial?db.prepare('SELECT * FROM publications WHERE id=?').get(id):main(delivery)
      permit(token,item)
      return item
    })
  }
  const main=delivery=>db.prepare('SELECT * FROM publications WHERE delivery=? AND trial=0').get(delivery)
  const byId=id=>{
    const row=db.prepare('SELECT * FROM publications WHERE id=?').get(id)
    if(!row||row.stopped) throw new ReportDenied()
    return row
  }
  async function state(item) {
    const [grant,notice]=await Promise.all([remote.grant(item),remote.notice(item)])
    return {id:item.id,grant,notice,stopped:!!db.prepare('SELECT stopped FROM publications WHERE id=?').get(item.id).stopped}
  }
  async function cancel(token,item,withdraw) {
    // 先阻断应用入口。远端补偿失败时再按原编号恢复，不能改走发布。
    transaction(db,()=>{
      owned(token,item.delivery)
      db.prepare('UPDATE publications SET stopped=1 WHERE id=?').run(item.id)
      if(withdraw) withdrawLink(db,token,item.delivery)
    })
    await remote.grant(item,'cancel')
    await remote.notice(item,'cancel')
    return state(item)
  }

  async function publish(token,delivery,digest,trial,observe) {
    const item=register(token,delivery,digest,trial)
    const {mode}=item
    await remote.grant(item,mode==='saga'?'direct':'try')
    if(mode==='tcc') await remote.notice(item,'try')
    if(observe) await observe('before',item)
    transaction(db,()=>permit(token,item))
    if(mode!=='saga') await remote.grant(item,'confirm')
    if(observe) await observe('confirmed',item)
    transaction(db,()=>permit(token,item))
    await remote.notice(item,mode==='tcc'?'confirm':'direct')
    if(observe) await observe('notified',item)
    transaction(db,()=>permit(token,item))
    return state(item)
  }

  async function command(token,delivery,input) {
    if(!input||Object.keys(input).sort().join()!=='action,confirm,digest'||input.confirm!==true)
      throw new InvalidRequest('请确认操作与版本')
    const r=owned(token,delivery)
    if(input.digest!==r.digest) throw new ReportDenied()
    if(input.action==='publish') return publish(token,delivery,r.digest)
    const item=main(delivery)
    if(!item) throw new InvalidRequest('请先登记发布')
    if(input.action==='withdraw') return cancel(token,item,true)
    throw new InvalidRequest('不支持的操作')
  }

  async function status(token,delivery) {
    owned(token,delivery)
    const item=main(delivery)
    if(!item) return {publication:null}
    const publication=await state(item)
    owned(token,delivery)
    return {publication}
  }

  async function allowed(item) {
    const grant=await remote.grant(item)
    if(grant?.revision!==1) throw new ReportDenied()
  }
  async function read(token,id) {
    const item=byId(id)
    receive(db,token,item.delivery)
    await allowed(item)
    return transaction(db,()=>{
      byId(id)
      const result=receive(db,token,item.delivery)
      if(result.digest!==item.digest) throw new ReportDenied()
      return result
    })
  }
  async function word(token,id,key,write) {
    const item=byId(id)
    const {task}=transaction(db,()=>permit(token,item))
    const ticket=policy.begin(token,task,key)
    await allowed(item)
    const bytes=await exportWord(db,token,task,4)
    await allowed(item)
    policy.send(token,ticket,()=>{
      permit(token,item)
      write(bytes)
    })
  }
  // 试验分支仅由本机脚本启动，不从 HTTP 接收策略名、故障点或回调。
  return {command,status,read,word,close:remote.close,
    experiment:{publish,state,cancel:(token,item)=>cancel(token,item,false)}}
}
