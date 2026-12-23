import assert from 'node:assert/strict'
import { serveTickets } from '../../src/business.ts'
import { connectTickets } from '../../src/mcp.ts'

const api=await serveTickets()
const query={name:'getTicket',args:{project:'PAY',id:'PAY-103'}}
try {
  const mcp=await connectTickets(api.port)
  try {
    const answer=await mcp.read(query)
    const [request,reply]=mcp.wire.slice(-2)
    assert.equal(request.method,'tools/call')
    assert.equal(request.id,reply.id)
    assert.equal(answer.id,query.args.id)
    console.log(request.method,request.id,reply.id,answer.id)
    await api.close()
    await assert.rejects(mcp.read(query),/工单 HTTP 服务不可用/)
    const [again,failure]=mcp.wire.slice(-2)
    assert.notEqual(again.id,request.id)
    assert.equal(again.id,failure.id)
    assert.equal(failure.result.isError,true)
    console.log('HTTP 已停，MCP 仍收到错误回包',failure.id)
    await mcp.close()
    const length=mcp.wire.length
    await assert.rejects(mcp.read(query),/MCP 连接已关闭/)
    assert.equal(mcp.wire.length,length)
    console.log('MCP 已停，没有新增往返')
  } finally { await mcp.close() }
} finally { await api.close() }
