import type { DatabaseSync } from 'node:sqlite'
import { transaction } from './snapshot.ts'
import { affected,type NodeId } from './lineage.ts'

export function withdrawMinute(db:DatabaseSync) {
  return transaction(db,()=>{
    const prior=db.prepare("SELECT targets FROM withdrawals WHERE source='MIN'").get()
    if(prior) return JSON.parse(String(prior.targets)) as NodeId[]
    const targets=affected(db,'MIN')
    const disabled=db.prepare("UPDATE sources SET active=0 WHERE id='MIN' AND project='PAY' AND active=1").run()
    if(disabled.changes!==1) throw Error('找不到待撤回的纪要')
    db.exec(`UPDATE evidence_access SET allowed=0,revision=revision+1
      WHERE source='MIN' AND project='PAY' AND version=1;`)
    db.prepare("INSERT INTO withdrawals VALUES('MIN',1,?,'blocked')").run(JSON.stringify(targets))
    return targets
  })
}

export function minuteCounts(db:DatabaseSync) {
  const count=(sql:string)=>Number(db.prepare(sql).get()!.n)
  return {
    chunks:count("SELECT count(*) n FROM chunks WHERE id='MIN' AND version=1"),
    vectors:count(`SELECT count(*) n FROM embeddings WHERE key IN
      (SELECT key FROM chunks WHERE id='MIN' AND version=1)`),
    memories:count(`SELECT count(*) n FROM memory_vectors WHERE project='PAY' AND kind='fact'
      AND ref GLOB 'MIN:1:*'`),
    bodies:count("SELECT count(*) n FROM artifacts WHERE payload IS NOT NULL")
  }
}

// 只处理这一批已登记的演练来源。原始审计快照、审批和回执保留，所有业务读取仍要判权。
export function cleanMinute(db:DatabaseSync) {
  return transaction(db,()=>{
    const job=db.prepare("SELECT targets,state FROM withdrawals WHERE source='MIN' AND version=1").get()
    if(!job) throw Error('尚未受理')
    const rows=()=>db.prepare("SELECT id,rows_removed FROM cleanup_receipts WHERE source='MIN' ORDER BY id").all()
    if(job.state==='done') return rows()
    const ids=affected(db,'MIN')
    if(JSON.stringify(ids)!==job.targets) throw Error('影响范围已变化')
    const before=minuteCounts(db)
    db.exec(`DELETE FROM memory_vectors WHERE project='PAY' AND kind='fact' AND ref GLOB 'MIN:1:*';
      DELETE FROM chunks WHERE id='MIN' AND version=1;`)
    const clear=db.prepare('UPDATE artifacts SET payload=NULL WHERE id=? AND payload IS NOT NULL')
    const record=db.prepare("INSERT INTO cleanup_receipts VALUES('MIN',?,?)")
    for(const key of ids) {
      if(clear.run(key).changes!==1) throw Error('缺少待清理正文')
      const extra=key==='minute-index'?before.chunks+before.vectors:key==='minute-memory'?before.memories:0
      record.run(key,1+extra)
    }
    if(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='coordination'").get()) {
      const invalidate=db.prepare('UPDATE personal_versions SET revision=revision+1,active=0 WHERE id=? AND active=1')
      const discard=db.prepare('DELETE FROM personal_cache WHERE id=?')
      for(const id of ids) { invalidate.run(id);discard.run(id) }
    }
    const after=minuteCounts(db)
    if(after.chunks||after.vectors||after.memories||after.bodies!==before.bodies-ids.length||
       db.prepare('PRAGMA foreign_key_check').get()) throw Error('清理未完成')
    db.exec("UPDATE withdrawals SET state='done' WHERE source='MIN'")
    return rows()
  })
}
