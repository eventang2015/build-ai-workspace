import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { selectModel, build } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { serveTickets, httpReader } from '../../src/business.ts'
import { connectTickets } from '../../src/mcp.ts'
import { demoSession, dispatch, type Action } from '../../src/tools.ts'
import { request } from '../../src/tokenizer.ts'

const api = await serveTickets()
const detail:Action = {name:'getTicket',args:{project:'PAY',id:'PAY-103'}}
try {
  const direct = await httpReader(api.port)(detail)
  const mcp = await connectTickets(api.port)
  try {
    const card = selectModel()
    const record = await withModel(card,async readyMs => {
      const start = performance.now()
      const messages = [
        {role:'system',content:'请调用一个合适的工具查询。'},
        {role:'user',content:'请查 PAY 项目的 PAY-103 详情。'}
      ]
      const base = {model:'qwen-local',temperature:0,max_tokens:128,tools:mcp.functions}
      const first = await request('/v1/chat/completions',{...base,messages,tool_choice:'auto'})
      const assistant = first.choices[0].message
      assert.equal(assistant.tool_calls?.length,1,'模型未提出单个调用')
      const tool = assistant.tool_calls[0]
      assert.ok(tool.id && tool.type === 'function')
      const proposal = {name:tool.function.name,args:JSON.parse(tool.function.arguments)}
      const result = await dispatch(demoSession,proposal,mcp.read)
      assert.ok(result.status === 'ok',result.status)
      assert.deepEqual(result.action,detail)
      assert.deepEqual(result.data,direct)
      const feedback = {role:'tool',tool_call_id:tool.id,content:JSON.stringify(result)}
      const last = await request('/v1/chat/completions',{...base,tool_choice:'none',
        messages:[...messages,assistant,feedback]})
      console.log('详情一致',result.data,'回传后原答',last.choices[0].message.content)
      return {card,build,readyMs,ms:Math.round(performance.now()-start),base,messages,assistant,
        direct,result,feedback,answer:last.choices[0].message,paths:[...api.paths],
        usage:[first.usage,last.usage],wire:[...mcp.wire]}
    })
    await api.close()
    await assert.rejects(mcp.read(detail),/工单 HTTP 服务不可用/)
    await mcp.close()
    await assert.rejects(mcp.read(detail),/MCP 连接已关闭/)
    console.log('HTTP 停止和 MCP 停止均已检出')
    writeFileSync('.local/mcp.json',JSON.stringify(record,null,2))
  } finally { await mcp.close() }
} finally { await api.close() }
