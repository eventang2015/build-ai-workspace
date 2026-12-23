import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { actual } from '../../src/budget.ts'

const report=JSON.parse(readFileSync('.local/budget.json','utf8'))
const blocked=report.results.find(r=>r.id==='required')
assert.equal(blocked.calls,0)
assert.equal(blocked.plan.error,'必需项超限')
console.log('甲',blocked.plan.error,'生成请求',blocked.calls)
const allowed=report.results.find(r=>r.id==='one-over')
const body=JSON.stringify({messages:allowed.plan.messages,max_tokens:report.reserve})
const received=[]
const server=createServer(async(req,res)=>{
  let content=''
  req.setEncoding('utf8')
  for await(const chunk of req) content+=chunk
  received.push(content)
  res.destroy()
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
try {
  const url='http://127.0.0.1:'+server.address().port
  await assert.rejects(fetch(url,{method:'POST',body,redirect:'error',signal:AbortSignal.timeout(5000)}),TypeError)
  assert.deepEqual(received,[body])
  const usage=actual(undefined,undefined)
  assert.deepEqual(usage,{input:null,output:null,truncated:null})
  console.log('乙 回环故障，收到请求',received.length,'计划输入',allowed.plan.tokens,'客户端实耗记录',usage)
} finally {
  const closed=once(server,'close')
  server.close()
  await closed
}
