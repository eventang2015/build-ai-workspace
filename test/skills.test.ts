import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { choose, assist } from '../src/skills.ts'
import { localReader } from '../src/tools.ts'

const discovered = ['listTickets','getTicket','exportAll']
test('023 先读清单，歧义、未知任务和越界编号不读正文', () => {
  const files:string[] = []
  const load = (file:string) => {
    files.push(file)
    return readFileSync('lessons/023/' + file,'utf8')
  }
  for (const task of ['查一下','周报与风险','风险','OPS-2 风险','PAY-103 PAY-104 风险','PAY-103a 风险']) {
    assert.equal(choose(task,discovered,{},undefined,load),undefined)
  }
  assert.deepEqual(files,[])
  assert.deepEqual(choose('PAY-103 风险',discovered,{},undefined,load)?.allowed,['getTicket'])
  assert.deepEqual(files,['risk-1.json'])
  assert.deepEqual(choose('周报',discovered,{allowed:['listTickets']},undefined,load)?.allowed,['listTickets'])
  assert.deepEqual(files,['risk-1.json','weekly-1.json'])
  assert.throws(() => choose('周报',discovered,{},3,load),/版本不存在/)
  assert.equal(files.length,2)
})
test('023 额外工具、无权查询与模型偷换编号均为零读取',async () => {
  let reads = 0
  const read = async () => {reads++; return []}
  const input = 'PAY-103 风险'
  const extra = await assist(input,read,discovered,{ask:async () =>
    '{"name":"exportAll","args":{"id":"PAY-103","project":"PAY"}}'})
  assert.equal(extra.stop,'denied')
  const denied = await assist(input,read,discovered,{policy:{allowed:['listTickets']},ask:async () => assert.fail()})
  assert.equal(denied.stop,'未获准读取详情')
  const wrong = await assist(input,read,discovered,{ask:async () =>
    '{"name":"getTicket","args":{"id":"PAY-102","project":"PAY"}}'})
  assert.equal(wrong.stop,'目标不符')
  assert.equal(reads,0)
})
test('023 默认回到一版，标题变化不改变已核工单',async () => {
  const ask = async () => '{"done":2,"blocked":["PAY-103"]}'
  const old = await assist('周报',localReader(),discovered,{mode:'fixed',ask})
  const next = await assist('周报',localReader(),discovered,{mode:'fixed',ask,version:2})
  assert.equal(old.skill?.version,1)
  assert.notEqual(old.skill?.hash,next.skill?.hash)
  assert.ok(old.markdown && next.markdown)
  assert.notEqual(old.markdown,next.markdown)
  assert.deepEqual(old.markdown.split('\n').slice(1),next.markdown.split('\n').slice(1))
})
test('023 实测逐次核对发给模型的正文、技能版本与工具范围',() => {
  const r = JSON.parse(readFileSync('lessons/023/observed.json','utf8'))
  for (const row of r.results) {
    if (!row.skill) {
      assert.equal(row.reads,0)
      assert.match(row.stop,/请指定/)
      continue
    }
    const skill = choose(row.input,r.names,{},row.skill.version)!
    assert.deepEqual(row.skill,JSON.parse(JSON.stringify(skill)))
    for (const call of row.modelCalls) assert.ok(call.sent[0].content.startsWith(skill.instruction))
  }
  assert.deepEqual(r.results.map((x:{reads:number}) => x.reads),[5,1,0,2])
  assert.equal(r.results[0].stop,'五轮上限')
  assert.equal(r.results[3].stop,'完成')
})
