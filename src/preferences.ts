import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'

export type Subject = {user:string,project:string}
export type Order = 'risk'|'total'

export function checkScope({user,project}:Subject) {
  if (!((user==='林' && (project==='PAY' || project==='OPS')) ||
      (user==='陈' && project==='PAY'))) throw Error('没有这个演练身份或项目的访问权')
}

function order(value:unknown):Order {
  if (value==='risk' || value==='total') return value
  throw Error('顺序只能是 risk 或 total')
}

export function openPreferences(path='.local/preferences.sqlite') {
  mkdirSync('.local',{recursive:true})
  return initPreferences(new DatabaseSync(path))
}

export function initPreferences(db:DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS report_order (
    user TEXT NOT NULL, project TEXT NOT NULL,
    first TEXT NOT NULL CHECK(first IN ('risk','total')),
    PRIMARY KEY(user,project)
  ) STRICT;
  CREATE TABLE IF NOT EXISTS report_detail (
    user TEXT NOT NULL, project TEXT NOT NULL, id TEXT NOT NULL UNIQUE,
    detail TEXT NOT NULL CHECK(detail IN ('摘要','明细')), PRIMARY KEY(user,project)
  ) STRICT`)
  return db
}

export function saveOrder(db:DatabaseSync,scope:Subject,value:string,confirmation:string) {
  checkScope(scope)
  if (confirmation!=='确认') throw Error('需要明确确认，未保存')
  db.prepare(`INSERT INTO report_order(user,project,first) VALUES(?,?,?)
    ON CONFLICT(user,project) DO UPDATE SET first=excluded.first`)
    .run(scope.user,scope.project,order(value))
}

export function resolveOrder(db:DatabaseSync,scope:Subject,once?:string) {
  checkScope(scope)
  if (once!==undefined) return {from:'本次',first:order(once)}
  const row = db.prepare('SELECT first FROM report_order WHERE user=? AND project=?')
    .get(scope.user,scope.project)
  return row ? {from:'已保存',first:order(row.first)} : {from:'默认',first:order('total')}
}

// 当前周报格式为标题、完成数、阻塞段及其来源。整段移动，不拆开脚注。
export function arrange(verified:string,first:Order) {
  const [title,total,...risk] = verified.split('\n')
  if (!title.startsWith('# ') || !/^完成数：\d+$/.test(total) || !risk[0]?.startsWith('阻塞编号：')) {
    throw Error('周报格式已变，请核对标题、统计和阻塞段')
  }
  return (order(first)==='risk'?[title,...risk,total]:[title,total,...risk]).join('\n')
}
