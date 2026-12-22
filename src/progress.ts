import type { DatabaseSync } from 'node:sqlite'
import { member, MissingTask, sessionDigest } from './team.ts'
import { transaction } from './snapshot.ts'
import { InvalidRequest } from './errors.ts'

export type Step='registered'|'tickets'|'retrieval'|'writing'|'verify'|'ready'|'failed'|'cancelled'
export class AlreadyEnded extends Error {}

export function record(db:DatabaseSync,id:string,step:Step) {
  const row=db.prepare('SELECT state,stop_reason FROM tasks_weekly WHERE id=?').get(id)
  const expected=step==='ready'?'ready':step==='failed'||step==='cancelled'?'failed':'running'
  if(row?.state!==expected || (row.stop_reason==='cancelled')!==(step==='cancelled')) throw new AlreadyEnded()
  db.prepare(`INSERT INTO task_events(task,seq,step)
    SELECT ?,coalesce(max(seq),0)+1,? FROM task_events WHERE task=?`).run(id,step,id)
}

function owner(db:DatabaseSync,token:string,id:string) {
  const task=db.prepare('SELECT project,user FROM tasks_weekly WHERE id=? AND control_digest=?')
    .get(id,sessionDigest(token))
  if(!task || member(db,token,String(task.project)).user!==task.user) throw new MissingTask()
}

export function events(db:DatabaseSync,token:string,id:string,after:number) {
  owner(db,token,id)
  if(!Number.isSafeInteger(after) || after<0) throw new InvalidRequest('进度编号无效')
  const last=db.prepare('SELECT max(seq) AS n FROM task_events WHERE task=?').get(id)?.n
  if(typeof last!=='number' || after>last) throw new InvalidRequest('进度超出范围')
  return db.prepare('SELECT seq,step FROM task_events WHERE task=? AND seq>? ORDER BY seq')
    .all(id,after) as {seq:number,step:Step}[]
}

export function cancel(db:DatabaseSync,token:string,id:string) {
  return transaction(db,()=>{
    owner(db,token,id)
    const result=db.prepare(`UPDATE tasks_weekly SET state='failed',stop_reason='cancelled'
      WHERE id=? AND state='running'`).run(id)
    if(result.changes) record(db,id,'cancelled')
    const current=db.prepare('SELECT state,stop_reason FROM tasks_weekly WHERE id=?').get(id)!
    return {id,state:current.stop_reason??current.state}
  })
}
