import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { demoSession, dispatch, localReader, ticketStore, type ReadTool } from '../src/tools.ts'
import { count } from '../src/report.ts'

const list = {name:'listTickets',args:{project:'PAY'}}
const get = {name:'getTicket',args:{project:'PAY',id:'PAY-103'}}
test('019 列表沿用三单，详情带来源，调用号由程序单独生成', async () => {
  const read = localReader()
  const a = await dispatch(demoSession,list,read)
  const b = await dispatch(demoSession,get,read)
  assert.ok(a.status === 'ok' && Array.isArray(a.data))
  assert.deepEqual(count(a.data),{done:2,blocked:['PAY-103']})
  assert.ok(b.status === 'ok' && !Array.isArray(b.data))
  assert.deepEqual(b.data,{id:'PAY-103',status:'阻塞',source:'D',version:1,note:'脱敏回调样本已延期。'})
  assert.notEqual(a.callId,b.callId)
})
test('019 未知工具、跨项目、错号、身份不符及额外字段在调用前拒绝', async () => {
  let calls = 0
  const read:ReadTool = async () => { calls++; return [] }
  for (const p of [
    null,{}, {...list,name:'deleteTicket'}, {...list,name:'toString'}, {...list,callId:'pretend'},
    {...list,args:{project:'OPS'}}, {...get,args:{project:'PAY',id:'OTHER-103'}},
    {...get,args:{project:'PAY',id:'PAY-103/1'}}, {...get,args:{project:'PAY',id:103}},
    {...get,args:{...get.args,user:'reader'}}, {...list,args:get.args}
  ]) {
    const result = await dispatch(demoSession,p,read)
    assert.equal(result.status,'denied')
    assert.ok(!('callId' in result))
  }
  assert.equal((await dispatch({...demoSession,user:'guest'},get,read)).status,'denied')
  assert.equal((await dispatch({...demoSession,project:'OPS'},get,read)).status,'denied')
  assert.equal(calls,0)
})
test('019 合法但没有记录，区别于故障', async () => {
  const missing = {...get,args:{...get.args,id:'PAY-999'}}
  assert.equal((await dispatch(demoSession,missing,localReader())).status,'empty')
  assert.equal((await dispatch(demoSession,list,localReader(ticketStore([])))).status,'empty')
  const fault = await dispatch(demoSession,list,async () => { throw Error('底层细节') })
  assert.equal(fault.status,'fault')
  assert.doesNotMatch(JSON.stringify(fault),/底层细节/)
})
test('019 两种实测协议各两条，原生回传引用服务生成的编号', () => {
  const {results} = JSON.parse(readFileSync('lessons/019/observed.json','utf8'))
  assert.deepEqual(results.map((r:{mode:string}) => r.mode),['application','application','native','native'])
  for (const r of results) {
    assert.equal(r.result.status,'ok')
    assert.equal(r.result.action.name,r.expected)
    if (r.mode === 'native') {
      const call = r.first.message.tool_calls[0]
      assert.equal(r.feedback.tool_call_id,call.id)
      assert.equal(r.feedback.role,'tool')
      assert.deepEqual(JSON.parse(call.function.arguments),r.result.action.args)
    } else {
      assert.deepEqual(JSON.parse(r.first.message.content),r.result.action)
      assert.ok(r.feedback.content.includes(r.result.callId))
    }
  }
})
