import assert from 'node:assert/strict'
import { mkdirSync,mkdtempSync,writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { selectModel,build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { peakBytes } from '../scripts/peak.ts'
import { request,properties } from '../src/tokenizer.ts'
import { demoSession,dispatch } from '../src/tools.ts'
import { compare,detail,tools } from '../lessons/078/cases.ts'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/pages-')
const trials=await compare(dir)
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[]
  const host=await tools(dir)
  try {
    const {mcp,log,expected,other,hidden}=host
    const base={model:'qwen-local',temperature:0,max_tokens:128,tools:mcp.functions}
    const messages=[
      {role:'system',content:'请调用一个合适的工具查询。'},
      {role:'user',content:'请查 PAY 项目的 PAY-103 详情。'}
    ]
    async function model(tool_choice) {
      const start=performance.now()
      const response=await request('/v1/chat/completions',{...base,messages,tool_choice})
      const message=response.choices[0].message
      const content=message.tool_calls?JSON.stringify(message.tool_calls.map(t=>t.function)):message.content
      calls.push({ms:Math.round(performance.now()-start),result:{content,usage:response.usage}})
      return message
    }
    const first=await model('auto')
    assert.equal(first.tool_calls?.length,1)
    const tool=first.tool_calls[0]
    assert.ok(tool.id&&tool.type==='function')
    const proposal={name:tool.function.name,args:JSON.parse(tool.function.arguments)}
    const response=await dispatch(demoSession,proposal,mcp.read)
    assert.equal(response.status,'ok')
    assert.deepEqual(response.action,detail)
    assert.deepEqual(response.data,expected)
    messages.push(first,{role:'tool',tool_call_id:tool.id,content:JSON.stringify(response)})
    const last=await model('none')
    assert.equal(typeof last.content,'string')
    const proof={trials,other,hidden,log,proposal,original:last.content,delivered:response.data}
    assert.doesNotMatch(JSON.stringify({proof,wire:mcp.wire}),/KITE|restricted/)
    assert.ok(log.every(b=>!b.problem&&b.unique===3))
    const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
    writeFileSync('.local/pages.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,proof},null,2))
    console.log('PAGES PASS',trials.length,trials.filter(t=>t.done===null).length,other,hidden,log.length,calls.length)
  } finally {await host.close()}
})
