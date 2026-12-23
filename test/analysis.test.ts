import { initEditions } from '../src/editions.ts'
import assert from 'node:assert/strict'
import test,{type TestContext} from 'node:test'
import { initAccess } from '../src/access.ts'
import { openTeam,login } from '../src/team.ts'
import { permission } from '../src/snapshot.ts'
import { ReportDenied,InvalidRequest } from '../src/errors.ts'
import { source,begin,codeEnabled } from '../src/analysis.ts'
import attempts from '../lessons/096/denied.json' with {type:'json'}

const author={project:'PAY',user:'林'}
function create(t:TestContext) {
  const db=openTeam(':memory:')
  t.after(()=>db.close())
  initEditions(db)
  initAccess(db)
  const {token}=login(db,{handle:'author'})
  permission(db,author,source,1,true)
  return {db,token}
}

test('096 两个固定操作只处理本批三张，拦截错数、额外正文或变更来源',t=>{
  const {db,token}=create(t)
  for(const operation of ['统计状态','列出阻塞'] as const) {
    const task=begin(db,token,operation)
    const json=task.run({operation})
    const row=JSON.parse(task.deliver(json).toString())
    assert.deepEqual(row.data,operation==='统计状态'?{done:2,blocked:1}:['PAY-103'])
    for(const change of [{data:0},{source:'OPS'},{version:2},{note:'额外正文'}])
      assert.throws(()=>task.deliver(JSON.stringify({...row,...change})),/复核失败/)
  }
})
test('096 程序、未知操作、越界来源、指定路径与超出确认范围的操作均拒绝',t=>{
  const {db,token}=create(t)
  assert.equal(codeEnabled,false)
  const task=begin(db,token,'统计状态')
  for(const input of [...attempts,null,[],{},'程序'])
    assert.throws(()=>task.run(input),InvalidRequest)
})
test('096 会话、项目成员、导出角色与来源授权缺一不可，撤回后再授权也不复用旧流程',t=>{
  const {db,token}=create(t)
  const input={operation:'统计状态'} as const
  const task=begin(db,token,input.operation)
  const json=task.run(input)
  assert.throws(()=>begin(db,'',input.operation))
  for(const handle of ['member','guest']) {
    const account=login(db,{handle})
    permission(db,{project:'PAY',user:account.user},source,1,true)
    assert.throws(()=>begin(db,account.token,input.operation),ReportDenied)
  }
  permission(db,author,source,1,false)
  assert.throws(()=>begin(db,token,input.operation),ReportDenied)
  permission(db,author,source,1,true)
  assert.throws(()=>task.run(input),ReportDenied)
  assert.throws(()=>task.deliver(json),ReportDenied)
})
