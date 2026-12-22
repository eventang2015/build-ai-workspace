import type { DatabaseSync } from 'node:sqlite'
import dictionary from '../lessons/042/dictionary.json' with {type:'json'}

// 本组现代上海样本以 +08:00 或 UTC 表达，拒绝没有时区的输入及自动滚动的日期。
export function instant(text:string) {
  const match=/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(\.\d{3})?(Z|\+08:00)$/.exec(text)
  if (!match) throw Error('需要含秒的 UTC 或 +08:00 时间')
  const ms=Date.parse(text)
  const offset=match[3]==='Z'?0:8*3600000
  if (!Number.isSafeInteger(ms) ||
      new Date(ms+offset).toISOString()!==match[1]+(match[2]??'.000')+'Z') throw Error('日期或时间越界')
  return ms
}

export function loadDictionary(db:DatabaseSync,data=dictionary) {
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS glossary (
      project TEXT,term TEXT,meaning TEXT NOT NULL,authority TEXT NOT NULL,
      PRIMARY KEY(project,term)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS tasks (
      project TEXT,task TEXT,rule TEXT NOT NULL,PRIMARY KEY(project,task)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS rules (
      project TEXT,rule TEXT,version INTEGER CHECK(version>0),
      effective INTEGER NOT NULL,known INTEGER NOT NULL,body TEXT NOT NULL,
      PRIMARY KEY(project,rule,version),UNIQUE(project,rule,effective)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS timeline (
      project TEXT,task TEXT,id TEXT,kind TEXT NOT NULL CHECK(kind IN ('延期','讨论')),
      happened INTEGER NOT NULL,known INTEGER NOT NULL CHECK(known>=happened),body TEXT NOT NULL,
      PRIMARY KEY(project,task,id),FOREIGN KEY(project,task) REFERENCES tasks(project,task)
    ) STRICT`)
  const {project,task,rule}=data
  db.exec('BEGIN IMMEDIATE')
  try {
    const term=db.prepare('INSERT INTO glossary VALUES(?,?,?,?)')
    for(const d of data.definitions) term.run(project,d.term,d.meaning,d.authority)
    db.prepare('INSERT INTO tasks VALUES(?,?,?)').run(project,task,rule)
    const add=db.prepare('INSERT INTO rules VALUES(?,?,?,?,?,?)')
    for(const r of data.rules) add.run(project,rule,r.version,instant(r.effective),instant(r.known),r.text)
    const event=db.prepare('INSERT INTO timeline VALUES(?,?,?,?,?,?,?)')
    for(const e of data.evidence) event.run(project,task,e.id,e.kind,instant(e.happened),instant(e.known),e.text)
    db.exec('COMMIT')
  } catch(e) {db.exec('ROLLBACK');throw e}
}

export function lookup(db:DatabaseSync,project:string,term:string) {
  return db.prepare('SELECT term,meaning,authority FROM glossary WHERE project=? AND term=?')
    .get(project,term) as {term:string,meaning:string,authority:string}|undefined
}

export function ruleAt(db:DatabaseSync,project:string,task:string,at:number,asOf:number) {
  return db.prepare(`SELECT r.rule,r.version,r.body,r.effective,r.known
    FROM tasks t JOIN rules r ON r.project=t.project AND r.rule=t.rule
    WHERE t.project=? AND t.task=? AND r.effective<=? AND r.known<=?
    ORDER BY r.effective DESC LIMIT 1`).get(project,task,at,asOf) as
    {rule:string,version:number,body:string,effective:number,known:number}|undefined
}

export function delay(db:DatabaseSync,project:string,task:string,asOf:number) {
  const record=db.prepare(`SELECT id,happened,known,body FROM timeline
    WHERE project=? AND task=? AND kind='延期' AND known<=? AND happened<=?
    ORDER BY happened DESC,known DESC,id LIMIT 1`).get(project,task,asOf,asOf)
  if (!record) return {status:'未核实',report:'尚无可核实的延期记录。'}
  const rule=ruleAt(db,project,task,Number(record.happened),asOf)
  const discussion=db.prepare(`SELECT id,body,known FROM timeline
    WHERE project=? AND task=? AND kind='讨论' AND known<=? AND happened<=?
    ORDER BY known,id`).all(project,task,asOf,asOf)
  const source=rule?rule.rule+' v'+rule.version:'尚无可查版本'
  const report=task+' 已登记延期。['+record.id+'] 事件时点的规则查询结果为 '+source+
    '。延期原因未核实，缺少该工单的验收失败记录和确认原因的复盘结论。'
  return {status:'延期',record,rule,discussion,report}
}
