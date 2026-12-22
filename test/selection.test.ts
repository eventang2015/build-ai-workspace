import assert from 'node:assert/strict'
import test from 'node:test'
import { openVectors, fingerprint } from '../src/vector.ts'
import { readablePages, team } from '../src/library.ts'
import { catalog, original, prepareFiles, selected, upload } from '../src/selection.ts'
import { parseReport, type Engine, InvalidRequest, ReportDenied } from '../src/application.ts'
import { login, openTeam } from '../src/team.ts'
import { taskService, readTask } from '../src/tasks.ts'
import { permission } from '../src/snapshot.ts'
import { author } from '../lessons/044/sample.ts'

const encode=async()=>({model:fingerprint,values:Float32Array.from({length:512},(_,i)=>i===0?1:0)})
const good={project:'PAY',file:'sample.md',base64:Buffer.from('本期只复查样本 Z77。').toString('base64')}
const setup=async(t:{after:(fn:()=>void)=>void})=>{
  const db=openTeam(':memory:',openVectors)
  t.after(()=>db.close())
  await prepareFiles(db,encode)
  const {token}=login(db,{handle:'author'})
  return {db,token}
}

test('048 未选择、空集合、多选重复或无权一律拒绝，库查询传空集合返回空',async t=>{
  const {db,token}=await setup(t)
  for(const documents of [undefined,[],['A','A'],['A','B','C','D'],['bad/name'],[1]]) {
    assert.throws(()=>parseReport({project:'PAY',documents},true),InvalidRequest)
  }
  assert.deepEqual(readablePages(db,{...team,ids:[]}),[])
  assert.deepEqual(readablePages(db,{...team,ids:['MIN']}).map(r=>r.id),['MIN','MIN'])
  const submit=taskService(db,{mode:'fixed',invoke:async()=>{throw Error('不应调用')}},encode)
  for(const id of ['BAD','IMG','HIDDEN','NONE']) {
    assert.throws(()=>selected(db,author,[id]),ReportDenied)
    await assert.rejects(submit(token,'bad'+id,{project:'PAY',documents:[id]}),ReportDenied)
  }
  assert.equal(db.prepare('SELECT count(*) AS n FROM tasks_weekly').get()?.n,0)
})

test('048 解析失败保持禁选，重复初始化不覆盖向量，另一成员不能访问上传原文',async t=>{
  const {db,token}=await setup(t)
  const f=await upload(db,token,good,encode)
  const bad=await upload(db,token,{...good,base64:'/w=='},encode)
  assert.equal(bad.state,'解析失败')
  assert.throws(()=>original(db,author,bad.id),ReportDenied)
  assert.equal(original(db,author,f.id).pages[0].body,'本期只复查样本 Z77。')
  for(const patch of [{file:'../test.md'},{project:'OPS'},{base64:''},{base64:'!!!!'},{user:'陈'}]) {
    await assert.rejects(upload(db,token,{...good,...patch},encode),InvalidRequest)
  }
  await prepareFiles(db,async()=>{throw Error('不应再次编码')})
  const chen={project:'PAY',user:'陈'}
  assert.equal(catalog(db,chen).some(row=>row.id===f.id),false)
  assert.throws(()=>original(db,chen,f.id),ReportDenied)
})

test('048 只勾选新文件，未选纪要失权不影响，所选撤销后私稿禁读',async t=>{
  const {db,token}=await setup(t)
  const f=await upload(db,token,good,encode)
  permission(db,author,'MIN',1,false)
  const sent:string[]=[]
  const model:Engine={mode:'fixed',invoke:async(messages,{schema})=>{
    sent.push(JSON.stringify(messages))
    return {content:schema?'{"done":2,"blocked":["PAY-103"]}':'本周首次完成99项。',usage:null,finish:'fixed'}
  }}
  const run=taskService(db,model,encode)
  const x=await run(token,'one',{project:'PAY',documents:[f.id]})
  assert.match(sent.join(''),/Z77/)
  assert.doesNotMatch(sent.join(''),/九十天|测试组|MIN:|QZ491/)
  assert.match(x.draft!.markdown,/12项/)
  assert.doesNotMatch(x.draft!.markdown,/99项/)
  assert.ok(!x.draft!.sources.includes('MIN@1'))
  permission(db,author,f.id,1,false)
  assert.throws(()=>readTask(db,token,x.id),ReportDenied)
})

test('048 迁移到另一份交接材料，检索只在两份确认的原文内，撤销期间不写私稿',async t=>{
  const {db,token}=await setup(t)
  const f=await upload(db,token,{...good,base64:Buffer.from('退货请附门店签收记录。').toString('base64')},encode)
  const run=taskService(db,{mode:'fixed',invoke:async(messages,{schema})=>{
    if(!schema) {
      const sent=JSON.stringify(messages)
      assert.match(sent,/门店签收记录/)
      assert.match(sent,/九十天/)
      assert.doesNotMatch(sent,/测试组/)
      permission(db,author,'KEEP',1,false)
    }
    return {content:schema?'{"done":2,"blocked":["PAY-103"]}':'本周首次完成12项。',usage:null,finish:'fixed'}
  }},encode)
  await assert.rejects(run(token,'store',{project:'PAY',documents:['KEEP',f.id]}),ReportDenied)
  assert.equal(db.prepare('SELECT count(*) AS n FROM drafts').get()?.n,0)
})
