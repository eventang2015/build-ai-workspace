import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { httpReader, serveTickets, decode } from '../src/business.ts'
import { approved, connectTickets } from '../src/mcp.ts'
import { demoSession, dispatch, type Action } from '../src/tools.ts'
import { weekly } from '../src/loop.ts'

const detail:Action = {name:'getTicket',args:{project:'PAY',id:'PAY-103'}}
const list:Action = {name:'listTickets',args:{project:'PAY'}}
test('022 两种读取与普通 HTTP 一致，越界零查询，分清两处断连',async () => {
  const api = await serveTickets()
  try {
    const mcp = await connectTickets(api.port)
    try {
      const direct = httpReader(api.port)
      for (const action of [list,detail]) assert.deepEqual(await mcp.read(action),await direct(action))
      assert.equal(api.paths.length,4)
      const denied = await dispatch(demoSession,{...list,args:{project:'OPS'}},mcp.read)
      assert.equal(denied.status,'denied')
      assert.equal((await fetch('http://127.0.0.1:' + api.port + '/projects/OPS/tickets')).status,403)
      assert.equal(api.paths.length,4)
      const result = await weekly('fixed',mcp.read,async () => '{"done":2,"blocked":["PAY-103"]}')
      assert.equal(result.stop,'完成')
      await api.close()
      await assert.rejects(mcp.read(detail),/工单 HTTP 服务不可用/)
      await mcp.close()
      await assert.rejects(mcp.read(detail),/MCP 连接已关闭/)
    } finally { await mcp.close() }
  } finally { await api.close() }
})
test('022 握手前不能查询，未知工具不能执行，通知没有响应', () => {
  const messages = [
    {id:1,method:'tools/list'},
    {id:2,method:'initialize',params:{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'test',version:'1'}}},
    {method:'notifications/initialized'},
    {id:3,method:'tools/call',params:{name:'deleteTicket',arguments:{project:'PAY'}}}
  ]
  const child = spawnSync(process.execPath,['src/stdio.ts','1'],{
    input:messages.map(m => JSON.stringify({jsonrpc:'2.0',...m})).join('\n') + '\n',encoding:'utf8',timeout:5000
  })
  assert.equal(child.status,0)
  const replies = child.stdout.trim().split('\n').map(line => JSON.parse(line))
  assert.equal(replies.length,3)
  assert.equal(replies[0].error.code,-32600)
  assert.equal(replies[2].error.code,-32602)
  assert.equal(replies[2].error.message,'未知工具')
})
test('022 实测链路从发现到回传，新增或被改写的定义不自动批准', () => {
  const row = JSON.parse(readFileSync('lessons/022/observed.json','utf8'))
  const tools = row.wire[4].result.tools
  assert.deepEqual(approved([...tools,{...tools[0],name:'extra'}]),row.base.tools)
  assert.equal(approved([{...tools[0],inputSchema:{}}]).length,0)
  assert.deepEqual(row.wire[5].params,{name:detail.name,arguments:detail.args})
  assert.equal(row.wire[5].id,row.wire[6].id)
  assert.equal(row.assistant.tool_calls[0].id,row.feedback.tool_call_id)
  assert.deepEqual(row.result.data,row.direct)
  assert.deepEqual(JSON.parse(row.wire[6].result.content[0].text).data,row.direct)
})
test('022 不接收跨项目、重复、无版本或编号错配的响应', () => {
  const row = {id:'PAY-103',status:'阻塞'}
  assert.throws(() => decode(list,{data:[row,row]}))
  assert.throws(() => decode(list,{data:[{...row,id:'OPS-103'}]}))
  assert.throws(() => decode(detail,{data:row}))
  assert.throws(() => decode(detail,{data:{...row,id:'PAY-104',source:'D',note:'备注',version:1}}))
})
