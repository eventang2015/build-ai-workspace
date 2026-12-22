import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { member,KeyConflict } from './team.ts'
import { transaction } from './snapshot.ts'
import { InvalidRequest,ReportDenied } from './errors.ts'
import type { taskService } from './tasks.ts'

export type Rule={zone:'Asia/Shanghai'|'UTC',trigger:'friday'|'issue'}
export type Tick={id:string,at:number,kind:Rule['trigger'],ticket?:string,first?:'risk'|'total'}
type Setting=Rule&{active:number,revision:number}
type Job={id:string,user:string,revision:number,period:string,first:'risk'|'total'|null,task:string|null,state:string}
const project='PAY'

export function initSubscriptions(db:DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS subscriptions(
    user TEXT PRIMARY KEY REFERENCES accounts(user),zone TEXT NOT NULL,trigger TEXT NOT NULL,
    revision INTEGER NOT NULL,active INTEGER NOT NULL CHECK(active IN (0,1))
  ) STRICT;
  CREATE TABLE IF NOT EXISTS friday_jobs(
    id TEXT PRIMARY KEY,user TEXT NOT NULL REFERENCES subscriptions(user),revision INTEGER NOT NULL,
    period TEXT NOT NULL,first TEXT,task TEXT UNIQUE REFERENCES tasks_weekly(id),state TEXT NOT NULL,
    UNIQUE(user,period)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS friday_events(
    user TEXT NOT NULL,event TEXT NOT NULL,payload TEXT NOT NULL,job TEXT REFERENCES friday_jobs(id),
    PRIMARY KEY(user,event)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS reminder_outbox(
    job TEXT PRIMARY KEY REFERENCES friday_jobs(id),state TEXT NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS private_reminders(
    job TEXT PRIMARY KEY REFERENCES reminder_outbox(job),user TEXT NOT NULL REFERENCES accounts(user)
  ) STRICT;`)
}

function owner(db:DatabaseSync,token:string) {
  const {user}=member(db,token,project)
  if(user!=='林'&&user!=='陈') throw new ReportDenied()
  return user
}
function settings(db:DatabaseSync,user:string) {
  return db.prepare('SELECT zone,trigger,active,revision FROM subscriptions WHERE user=?').get(user) as Setting|undefined
}
function authorized(db:DatabaseSync,user:string,revision:number) {
  const rule=settings(db,user)
  if(!rule?.active||rule.revision!==revision) return false
  return db.prepare(`SELECT count(*) n FROM evidence_access WHERE project='PAY' AND user=?
    AND source IN ('NOW','D','T17-E1','KEEP') AND version=1 AND allowed=1`).get(user)?.n===4
}

export function subscription(db:DatabaseSync,token:string) {
  return transaction(db,()=>{
    const user=owner(db,token)
    const rule=settings(db,user)
    const jobs=db.prepare(`SELECT j.id,j.period,j.state,j.task,r.job IS NOT NULL AS reminded
      FROM friday_jobs j LEFT JOIN private_reminders r ON j.id=r.job AND r.user=j.user
      WHERE j.user=? ORDER BY j.rowid DESC`).all(user)
    return {rule:rule??null,jobs}
  })
}

export function changeRule(db:DatabaseSync,token:string,input:unknown) {
  if(!input||typeof input!=='object'||!('active' in input)||typeof input.active!=='boolean')
    throw new InvalidRequest('需要明确选择是否订阅')
  const fields=Object.keys(input).sort().join()
  return transaction(db,()=>{
    const user=owner(db,token)
    const prior=settings(db,user)
    if(input.active===false&&fields==='active') {
      db.prepare('UPDATE subscriptions SET active=0,revision=revision+1 WHERE user=? AND active=1').run(user)
    } else if(input.active===true&&fields==='active,trigger,zone'&&'zone' in input&&'trigger' in input&&
      (input.zone==='Asia/Shanghai'||input.zone==='UTC')&&(input.trigger==='friday'||input.trigger==='issue')) {
      if(!prior?.active||prior.zone!==input.zone||prior.trigger!==input.trigger)
        db.prepare(`INSERT INTO subscriptions VALUES(?,?,?,1,1) ON CONFLICT(user) DO UPDATE SET
          zone=excluded.zone,trigger=excluded.trigger,revision=revision+1,active=1`).run(user,input.zone,input.trigger)
    } else throw new InvalidRequest('请核对时区和触发方式')
    return subscription(db,token)
  })
}

// 事件时间来自受信的教学时钟。上海时间与 UTC 的日历日期可能不同。
export function windowFor(rule:Rule,event:Tick) {
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:rule.zone,weekday:'short',year:'numeric',
    month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(event.at)
  const value=(kind:string)=>parts.find(p=>p.type===kind)!.value
  const hour=Number(value('hour'))
  if(rule.trigger!==event.kind||value('weekday')!=='Fri'||hour<9||hour>=18) return null
  if(event.kind==='issue'&&event.ticket!=='PAY-103') return null
  if(event.kind==='friday'&&hour!==9) return null
  return [value('year'),value('month'),value('day')].join('-')
}

export function receiveTick(db:DatabaseSync,token:string,event:Tick) {
  return transaction(db,()=>{
    const user=owner(db,token)
    const payload=JSON.stringify([event.kind,event.at,event.ticket,event.first])
    const old=db.prepare('SELECT job,payload FROM friday_events WHERE user=? AND event=?').get(user,event.id)
    if(old) {
      if(old.payload!==payload) throw new KeyConflict()
      return old.job as string|null
    }
    const rule=settings(db,user)
    const period=rule?.active?windowFor(rule,event):null
    let job:string|null=null
    if(rule&&period&&authorized(db,user,rule.revision)) {
      db.prepare(`INSERT INTO friday_jobs VALUES(?,?,?,?,?,NULL,'queued')
        ON CONFLICT(user,period) DO NOTHING`).run(randomUUID(),user,rule.revision,period,event.first??null)
      job=String(db.prepare('SELECT id FROM friday_jobs WHERE user=? AND period=?').get(user,period)!.id)
    }
    db.prepare('INSERT INTO friday_events VALUES(?,?,?,?)').run(user,event.id,payload,job)
    return job
  })
}

function lookup(db:DatabaseSync,token:string,id:string) {
  const user=owner(db,token)
  const job=db.prepare('SELECT * FROM friday_jobs WHERE id=? AND user=?').get(id,user) as Job|undefined
  if(!job) throw new ReportDenied()
  return job
}

export async function executeDraft(db:DatabaseSync,token:string,id:string,submit:ReturnType<typeof taskService>) {
  const check=()=>{
    const current=lookup(db,token,id)
    if(!authorized(db,current.user,current.revision)) throw new ReportDenied()
  }
  const job=transaction(db,()=>{
    const job=lookup(db,token,id)
    if(job.state!=='queued') return
    if(!authorized(db,job.user,job.revision)) {
      db.prepare("UPDATE friday_jobs SET state='stopped' WHERE id=?").run(id)
      return
    }
    return job
  })
  if(!job) return
  try {
    const result=await submit(token,'sub-'+job.id,{project,documents:['KEEP'],
      ...(job.first?{first:job.first}:{})},undefined,check)
    if(result.state==='running') return
    if(result.state!=='ready') throw Error('私稿生成未成功')
    transaction(db,()=>{
      check()
      const saved=db.prepare("UPDATE friday_jobs SET task=?,state='ready' WHERE id=? AND state='queued'")
        .run(result.id,id)
      if(saved.changes) db.prepare("INSERT INTO reminder_outbox VALUES(?,'pending')").run(id)
    })
  } catch(error) {
    db.prepare("UPDATE friday_jobs SET state='failed' WHERE id=? AND state='queued'").run(id)
    throw error
  }
}

export function notify(db:DatabaseSync,token:string,id:string) {
  return transaction(db,()=>{
    const {user,revision,state}=lookup(db,token,id)
    if(state!=='ready') return
    const ok=authorized(db,user,revision)
    const moved=db.prepare("UPDATE reminder_outbox SET state=? WHERE job=? AND state='pending'")
      .run(ok?'sent':'suppressed',id)
    if(ok&&moved.changes) db.prepare('INSERT INTO private_reminders VALUES(?,?)').run(id,user)
  })
}
