import type { DatabaseSync } from 'node:sqlite'
import { permission,transaction } from './snapshot.ts'
import { affected,type NodeId } from './lineage.ts'
import { ReportDenied } from './errors.ts'

// 在本次练习中，纪要的个人许可只来自联调组。没有部门或个人的其他授权渠道。
export function prepareGroup(db:DatabaseSync) {
  transaction(db,()=>{
    db.exec(`CREATE TABLE coordination(user TEXT PRIMARY KEY REFERENCES accounts(user)) STRICT;
      INSERT INTO coordination SELECT user FROM memberships WHERE project='PAY' AND user<>'吴';
      CREATE TABLE personal_versions(user TEXT,id TEXT REFERENCES artifacts(id),
        revision INTEGER NOT NULL,active INTEGER NOT NULL CHECK(active IN(0,1)),PRIMARY KEY(user,id)) STRICT;
      CREATE TABLE personal_cache(user TEXT,id TEXT,revision INTEGER NOT NULL,digest TEXT NOT NULL,
        PRIMARY KEY(user,id),FOREIGN KEY(user,id) REFERENCES personal_versions(user,id)) STRICT;`)
    permission(db,{project:'PAY',user:'吴'},'MIN',1,false)
  })
}

export function leaveGroup(db:DatabaseSync,user:string) {
  return transaction(db,()=>{
    if(!db.prepare('SELECT 1 FROM coordination WHERE user=?').get(user)) throw new ReportDenied()
    const targets=affected(db,'MIN')
    db.prepare('DELETE FROM coordination WHERE user=?').run(user)
    permission(db,{project:'PAY',user},'MIN',1,false)
    const mark=db.prepare(`UPDATE personal_versions SET active=0,revision=revision+1
      WHERE user=? AND id=? AND active=1`)
    const changed:NodeId[]=[]
    for(const id of targets) if(mark.run(user,id).changes===1) changed.push(id)
    return changed
  })
}

export function removeStale(db:DatabaseSync,user:string) {
  return transaction(db,()=>db.prepare(`DELETE FROM personal_cache AS c WHERE user=? AND EXISTS(
    SELECT 1 FROM personal_versions v WHERE v.user=c.user AND v.id=c.id
    AND v.active=0 AND v.revision>c.revision) RETURNING id`).all(user).map(r=>String(r.id)).sort())
}
