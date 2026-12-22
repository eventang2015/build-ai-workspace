import { openTeam,login } from '../../src/team.ts'
import { initEditions,freezeReport } from '../../src/editions.ts'
import { initChanges } from '../../src/wording.ts'
import { initSharing } from '../../src/sharing.ts'
import { taskService } from '../../src/tasks.ts'
import { prepareFiles } from '../../src/selection.ts'
import { openVectors,fingerprint } from '../../src/vector.ts'

const encode=async()=>({model:fingerprint,values:Float32Array.from({length:512},(_,i)=>Number(!i))})

export async function reviewSample(t:{after:(f:()=>void)=>void}) {
  const db=openTeam(':memory:',openVectors)
  t.after(()=>db.close())
  initEditions(db)
  initChanges(db)
  initSharing(db)
  await prepareFiles(db,encode)
  const [a,b,c]=['author','member','guest'].map(handle=>login(db,{handle}).token)
  const submit=taskService(db,{mode:'fixed',invoke:async(_,{schema})=>({
    content:schema?'{"done":2,"blocked":["PAY-103"]}':'本周首次完成12项。',usage:null,finish:'fixed'
  })},encode)
  const {id}=await submit(a,'review',{project:'PAY',documents:['KEEP']})
  const start=freezeReport(db,a,id,{note:'据本期事件、工单和资料编写。'})
  return {db,a,b,c,start,id}
}
