import type { DatabaseSync } from 'node:sqlite'
import { InvalidRequest } from './errors.ts'

export type Stage='generated'|'pending'|'returned'|'resubmitted'|'approved'|'cancelled'
export type Action='submit'|'return'|'supply'|'approve'|'cancel'
const edges:Record<Stage,Partial<Record<Action,Stage>>>={
  generated:{submit:'pending'},
  pending:{return:'returned',approve:'approved',cancel:'cancelled'},
  returned:{supply:'resubmitted',cancel:'cancelled'},
  resubmitted:{return:'returned',approve:'approved',cancel:'cancelled'},
  approved:{},
  cancelled:{}
}

export function move(stage:Stage,action:Action) {
  const to=edges[stage][action]
  if(!Object.hasOwn(edges[stage],action)||!to) throw new InvalidRequest('当前状态不允许这个操作')
  return to
}

export function initWorkflow(db:DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS review_flow(
    task TEXT PRIMARY KEY,version INTEGER NOT NULL,digest TEXT NOT NULL,stage TEXT NOT NULL,
    comment TEXT NOT NULL REFERENCES comments(id),assignment TEXT NOT NULL REFERENCES assignments(id),
    reason TEXT,approval TEXT REFERENCES approvals(id),
    FOREIGN KEY(task,version) REFERENCES editions(task,version)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS review_event(
    task TEXT NOT NULL REFERENCES review_flow(task),operation TEXT NOT NULL,actor TEXT NOT NULL,
    request TEXT NOT NULL,prior TEXT NOT NULL,result TEXT NOT NULL,PRIMARY KEY(task,operation)
  ) STRICT;`)
}

export function flowAllows(db:DatabaseSync,task:string,version:number,id:string) {
  const row=db.prepare('SELECT stage,version,approval FROM review_flow WHERE task=?').get(task)
  return !row || (row.stage==='approved' && row.version===version && row.approval===id)
}
