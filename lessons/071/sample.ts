import { openTeam,login } from '../../src/team.ts'
import { prepareFiles } from '../../src/selection.ts'
import { fingerprint,openVectors } from '../../src/vector.ts'
import { taskService } from '../../src/tasks.ts'
import { initEditions,freezeReport } from '../../src/editions.ts'
import { recipients,initSharing,deliver } from '../../src/sharing.ts'
import { assign,comment } from '../../src/review.ts'
import { approve } from '../../src/approval.ts'
import { initJobs } from '../../src/reading.ts'

export async function readingSample(t:{after:(fn:()=>void)=>void}) {
  const db=openTeam(':memory:',openVectors)
  t.after(()=>db.close())
  const encode=async()=>({model:fingerprint,values:Float32Array.from({length:512},(_,i)=>Number(i===0))})
  await prepareFiles(db,encode)
  initEditions(db)
  initSharing(db)
  initJobs(db)
  const a=login(db,{handle:'author'}).token
  const b=login(db,{handle:'member'}).token
  const c=login(db,{handle:'reader1'}).token
  const submit=taskService(db,{mode:'fixed',invoke:async(_messages,{schema})=>({
    content:schema?'{"done":2,"blocked":["PAY-103"]}':'本周首次完成12项。',usage:null,finish:'fixed'
  })},encode)
  const {id}=await submit(a,'reading',{project:'PAY',documents:['MIN']})
  const {digest}=freezeReport(db,a,id,{note:'含交样材料'})
  const note=comment(db,a,id,4,{block:'risk',body:'核对目前风险'})
  const assignment=assign(db,a,note.id,'陈').id
  approve(db,b,note.id,{assignment,confirm:true,digest,recipients})
  const delivery=String(deliver(db,a,id,{confirm:true,digest,recipients}).id)
  return {db,delivery,b,c,d:login(db,{handle:'reader2'}).token}
}
