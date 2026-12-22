import { DatabaseSync } from 'node:sqlite'
import { createHash,randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { InvalidRequest, ReportDenied } from './errors.ts'
import { transaction, permission, freeze } from './snapshot.ts'
import { initPreferences, saveOrder } from './preferences.ts'
import { loadInbox } from '../lessons/045/sample.ts'
import { items,author } from '../lessons/044/sample.ts'

export class LoginRequired extends Error {}
export class MissingTask extends Error {}
export class KeyConflict extends Error {}

export function openTeam(path:string,connect=(file:string)=>new DatabaseSync(file)) {
  if(path!==':memory:') mkdirSync(dirname(path),{recursive:true})
  const db=connect(path)
  try {
    db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS accounts(handle TEXT PRIMARY KEY,user TEXT NOT NULL UNIQUE) STRICT;
      CREATE TABLE IF NOT EXISTS memberships(
        user TEXT REFERENCES accounts(user),project TEXT,PRIMARY KEY(user,project)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS sessions(
        digest TEXT PRIMARY KEY,user TEXT NOT NULL REFERENCES accounts(user),expires INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS tasks_weekly(
        id TEXT PRIMARY KEY,user TEXT NOT NULL REFERENCES accounts(user),project TEXT NOT NULL,
        request_key TEXT NOT NULL,params TEXT NOT NULL,created INTEGER NOT NULL,
        state TEXT NOT NULL CHECK(state IN ('running','ready','failed')),
        UNIQUE(user,project,request_key)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS drafts(
        id TEXT PRIMARY KEY,task TEXT NOT NULL UNIQUE REFERENCES tasks_weekly(id),
        body TEXT NOT NULL CHECK(json_valid(body)),bindings TEXT NOT NULL CHECK(json_valid(bindings))
      ) STRICT`)
    transaction(db,()=>{
      if(db.prepare('SELECT 1 FROM accounts LIMIT 1').get()) return
      db.exec(`INSERT INTO accounts VALUES('author','林'),('member','陈'),('guest','访客');
        INSERT INTO memberships VALUES('林','PAY'),('陈','PAY'),('林','OPS')`)
      initPreferences(db)
      loadInbox(db)
      saveOrder(db,author,'risk','确认')
      const member={user:'陈',project:'PAY'}
      for(const r of items) permission(db,member,r.id,r.version,true)
      for(const id of ['REQ','IMG','KEEP','BAD']) permission(db,member,id,1,true)
      freeze(db,member,items)
    })
    return db
  } catch(error) { db.close();throw error }
}

function digest(token:string) {
  return createHash('sha256').update(token).digest('hex')
}

// 仅限虚构资料的教学身份选择器。
export function login(db:DatabaseSync,input:unknown) {
  if(!input || typeof input!=='object' || Object.keys(input).length!==1 ||
     !('handle' in input) || typeof input.handle!=='string') throw new InvalidRequest('请指定教学身份')
  const account=db.prepare('SELECT user FROM accounts WHERE handle=?').get(input.handle)
  if(!account) throw new LoginRequired()
  const token=randomBytes(32).toString('hex')
  const user=String(account.user)
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token),user,Date.now()+3600000)
  const projects=db.prepare('SELECT project FROM memberships WHERE user=? ORDER BY project DESC')
    .all(user).map(r=>String(r.project))
  return {token,user,projects}
}

export function logout(db:DatabaseSync,token:string) {
  db.prepare('DELETE FROM sessions WHERE digest=?').run(digest(token))
}

export function sessionUser(db:DatabaseSync,token:string) {
  const row=db.prepare('SELECT user FROM sessions WHERE digest=? AND expires>?').get(digest(token),Date.now())
  if(!row) throw new LoginRequired()
  return String(row.user)
}

export function member(db:DatabaseSync,token:string,project:string) {
  const user=sessionUser(db,token)
  if(!db.prepare('SELECT 1 FROM memberships WHERE user=? AND project=?').get(user,project))
    throw new ReportDenied('没有项目权限')
  return {user,project}
}
