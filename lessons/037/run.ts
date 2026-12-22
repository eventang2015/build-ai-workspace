import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { withModel } from '../../scripts/session.ts'
import { selectModel } from '../../scripts/local.ts'
import { openIndexed } from '../../src/indexed.ts'
import { openPreferences } from '../../src/preferences.ts'
import { formatSession, propose, summarize } from '../../src/format.ts'
import { personalized } from '../../src/personalized.ts'
import cases from './cases.json' with {type:'json'}

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/choices-')
const path=dir+'/choices.sqlite'
const scope={user:'林',project:'PAY'}
let db=openPreferences(path)
let session=formatSession(db,scope)
function restart() {
  db.close()
  db=openPreferences(path)
  session=formatSession(db,scope)
}
try {
  await withModel(selectModel(),async readyMs=>{
    const index=await openIndexed()
    try {
      const start=performance.now()
      const base=await personalized(db,scope,index.run)
      const draftMs=Math.round(performance.now()-start)
      const steps=[]
      for (const test of cases) {
        const {input,confirm}=test
        const before=session.view()
        const answer=await propose(input)
        const message=session.offer(input,answer.finish==='stop'?answer.content:'')
        const proposed=session.view()
        assert.equal(before.stored,proposed.stored)
        const action=proposed.candidate?session.decide(confirm):'未采用'
        const after=session.view()
        const detail=session.take()
        // 固定同一份核验后的内容，只比较详略，不重复调用业务服务。
        const printed=detail==='摘要'?summarize(base.markdown):base.markdown
        restart()
        const reopened=session.view()
        const passed=answer.intent?.term===test.term && answer.intent?.value===test.value &&
          reopened.stored===test.expected && detail===test.used
        steps.push({input,confirm,before,answer,message,proposed,action,after,detail,printed,reopened,passed})
        console.log(input,answer.content,message,action,detail,reopened.stored,passed)
      }
      const record={readyMs,draftMs,steps}
      writeFileSync('.local/choices.json',JSON.stringify(record,null,2))
      console.log('真实分类和状态均符合预期',steps.filter(s=>s.passed).length,'/',steps.length)
      assert.ok(steps.every(s=>s.passed),'有步骤未通过，请检查原答、确认动作和重启状态')
    } finally {await index.close()}
  })
} finally {db.close();rmSync(dir,{recursive:true})}
