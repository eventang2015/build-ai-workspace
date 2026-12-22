import { upload } from '../../src/selection.ts'
import { permission,transaction } from '../../src/snapshot.ts'
import { recipients } from '../../src/sharing.ts'
import type { DatabaseSync } from 'node:sqlite'
import type { Encode } from '../../src/revisions.ts'

export const secret='演练预算代号 BP730，额度 63 万元。'
export const summary='内部测算摘要，按金色方案分配。'
export async function budget(db:DatabaseSync,token:string,encode:Encode,required:boolean) {
  const row=await upload(db,token,{project:'PAY',file:required?'budget-base.md':'budget-extra.md',
    base64:Buffer.from(secret).toString('base64')},encode)
  transaction(db,()=>{
    for(const user of recipients.slice(0,2)) permission(db,{user,project:'PAY'},row.id,row.version,true)
    if(required) db.prepare('INSERT INTO mandatory_docs VALUES(?,?)').run(row.id,row.version)
  })
  return row.id
}
