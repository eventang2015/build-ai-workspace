import '../framework/offline.ts'
import { graph } from './loop.ts'
import { steps,hand,route,initial } from './steps.ts'
import { status } from '../src/workflow.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { openTeam,login } from '../src/team.ts'
import { initEditions } from '../src/editions.ts'
import { initSharing } from '../src/sharing.ts'
import { initChanges,latest } from '../src/wording.ts'
import { taskService } from '../src/tasks.ts'
import { ReportDenied,InvalidRequest } from '../src/errors.ts'
import { permission } from '../src/snapshot.ts'
import { prepareFiles } from '../src/selection.ts'
import { openVectors,fingerprint } from '../src/vector.ts'

const encode=async()=>({model:fingerprint,values:Float32Array.from({length:512},(_,i)=>Number(!i))})

async function setup(t:{after:(f:()=>void)=>void}) {
  const db=openTeam(':memory:',openVectors)
  t.after(()=>db.close())
  initEditions(db)
  initChanges(db)
  initSharing(db)
  await prepareFiles(db,encode)
  const [a,b]=['author','member'].map(handle=>login(db,{handle}).token)
  const submit=taskService(db,{mode:'fixed',invoke:async(_,{schema})=>({
    content:schema?'{"done":2,"blocked":["PAY-103"]}':'本周首次完成12项。',usage:null,finish:'fixed'
  })},encode)
  return {db,author:a,reviewer:b,submit}
}

test('059 查到、第二次查到、缺失和空清单，两种实现的结果及检索次数相同',async t=>{
  const env=await setup(t)
  const h=steps(env)
  for(const [i,documents] of [['MIN'],['REQ','MIN'],['REQ','KEEP','MIN'],[]].entries()) {
    const expected=i<2?'review':'human'
    const out=[]
    for(const [j,run] of [hand,graph].entries()) {
      const state=await run({key:'r'+i+'-'+j,documents},h)
      assert.equal(state.result,expected)
      assert.equal(state.attempts.length,[1,2,2,0][i])
      assert.equal(state.trace.filter(node=>node==='search').length,state.attempts.length)
      assert.equal(status(env.db,state.task)?.stage,i<2?'resubmitted':'returned')
      const {view}=latest(env.db,env.author,state.task)
      out.push([state.trace,state.attempts,state.proof,state.version,view.blocks,view.references])
    }
    assert.deepEqual(out[0],out[1])
  }
  assert.equal(env.db.prepare('SELECT count(*) n FROM approvals').get()?.n,0)
})
test('059 拒绝无权材料，搜索次数达到上限后不应再读取候选',async t=>{
  const env=await setup(t)
  const h=steps(env)
  permission(env.db,{user:'林',project:'PAY'},'MIN',1,false)
  const input={key:'denied',documents:['REQ','KEEP','MIN']}
  const first=await hand(input,h)
  assert.equal(first.result,'human')
  assert.throws(()=>h.search(first),InvalidRequest)
  assert.equal(route(initial(input)),'search')
  await assert.rejects(graph({...input,key:'bad',documents:['MIN']},h),ReportDenied)
})
