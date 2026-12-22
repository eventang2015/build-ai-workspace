import test from 'node:test'
import assert from 'node:assert/strict'
import { openTeam, login, MissingTask } from '../src/team.ts'
import { openVectors, fingerprint } from '../src/vector.ts'
import { prepareFiles } from '../src/selection.ts'
import { taskService } from '../src/tasks.ts'
import { initEditions, freezeReport, openEdition } from '../src/editions.ts'
import { permission } from '../src/snapshot.ts'
import { ReportDenied, InvalidRequest } from '../src/errors.ts'
import { author } from '../lessons/044/sample.ts'

const encode=async()=>({model:fingerprint,values:Float32Array.from({length:512},(_,i)=>Number(!i))})
const note='门店交接资料由值班员复查。'

async function setup(t:{after:(done:()=>void)=>void}) {
  const db=openTeam(':memory:',openVectors)
  t.after(()=>db.close())
  initEditions(db)
  await prepareFiles(db,encode)
  const {token}=login(db,{handle:'author'})
  const run=taskService(db,{mode:'fixed',invoke:async(_,{schema})=>({
    content:schema?'{"done":2,"blocked":["PAY-103"]}':'本周首次完成99项。',usage:null,finish:'fixed'
  })},encode)
  const {id}=await run(token,'freeze',{project:'PAY',documents:['KEEP']})
  return {db,token,id}
}

test('050 绑定源事实，说明与引文独立，同版本重试保持内容不变',async t=>{
  const {db,token,id}=await setup(t)
  for(const input of [{note:''},{note:'x'.repeat(101)},{note:'a\nb'},{note,author:'陈'},{note,count:99}])
    assert.throws(()=>freezeReport(db,token,id,input),InvalidRequest)
  const a=freezeReport(db,token,id,{note})
  assert.deepEqual(a,freezeReport(db,token,id,{note}))
  assert.equal(a.view.blocks.length,5)
  assert.deepEqual(a.view.blocks[4].lines,[note])
  assert.equal(a.view.references.length,5)
  assert.match(a.view.blocks[0].lines[0],/首次完成12项/)
  assert.equal(a.view.blocks[3].lines[0].slice(-3),a.view.blocks[1].lines[0].slice(-3))
  assert.match(a.view.references.join(' '),/KEEP:1:1:line/)
  assert.throws(()=>freezeReport(db,token,id,{note:'修改后'}),InvalidRequest)
  for(const sql of ['UPDATE editions SET version=5','DELETE FROM editions','INSERT OR REPLACE INTO editions SELECT * FROM editions'])
    assert.throws(()=>db.exec(sql),/冻结稿/)
  assert.deepEqual(openEdition(db,token,id,4,true),a)
})

test('050 可读不等于可导出，重新初始化不恢复已撤销的导出权限，依据失权时预览也停止',async t=>{
  const {db,token,id}=await setup(t)
  freezeReport(db,token,id,{note})
  db.exec('DELETE FROM export_rights')
  initEditions(db)
  assert.equal(openEdition(db,token,id,4).allowed,false)
  assert.throws(()=>openEdition(db,token,id,4,true),ReportDenied)
  const other=login(db,{handle:'member'}).token
  assert.throws(()=>openEdition(db,other,id,4),MissingTask)
  assert.throws(()=>openEdition(db,token,id,5),MissingTask)
  permission(db,author,'KEEP',1,false)
  assert.throws(()=>openEdition(db,token,id,4),ReportDenied)
})

test('050 对照原文，拒绝私稿引用被改写',async t=>{
  const {db,token,id}=await setup(t)
  db.prepare("UPDATE drafts SET body=json_set(body,'$.citations[0].text','门店不再回收小票') WHERE task=?").run(id)
  assert.throws(()=>freezeReport(db,token,id,{note}),/引文与原文不符/)
  assert.equal(db.prepare('SELECT count(*) n FROM editions').get()?.n,0)
})
