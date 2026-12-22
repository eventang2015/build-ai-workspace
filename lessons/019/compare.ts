import { writeFileSync } from 'node:fs'
import { selectModel, build } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { properties, request } from '../../src/tokenizer.ts'
import { actionSchema, definitions, demoSession, dispatch, localReader } from '../../src/tools.ts'
import { createHash } from 'node:crypto'

const cases = [
  {question:'请列出 PAY 本周工单。',expected:'listTickets'},
  {question:'请查 PAY 项目的 PAY-103 详情。',expected:'getTicket'}
]
const card = selectModel()
const read = localReader()
const base = {model:'qwen-local',temperature:0,max_tokens:128}
async function send(messages:object[], options = {}) {
  const answer = await request('/v1/chat/completions',{...base,messages,...options})
  const choice = answer.choices[0]
  return {message:choice.message,finish:choice.finish_reason,usage:answer.usage}
}

await withModel(card, async readyMs => {
  const {window,template} = await properties()
  const results = []
  for (const mode of ['application','native']) {
    const native = mode === 'native'
    for (const item of cases) {
      const start = performance.now()
      const messages = [
        {role:'system',content:native ? '请调用一个合适的工具查询。' :
          '先输出一个查询动作 JSON。列本周工单用 listTickets，参数 project。查一张用 getTicket，参数 project 和 id。格式 {"name":"工具名","args":{"project":"项目代号"}}。'},
        {role:'user',content:item.question}
      ]
      const options = native ? {tools:definitions,tool_choice:'auto'} :
        {response_format:{type:'json_schema',json_schema:{name:'action',strict:true,schema:actionSchema}}}
      const first = await send(messages,options)
      const m = first.message
      const tool = m.tool_calls?.length === 1 ? m.tool_calls[0] : undefined
      let proposal:unknown
      try {
        if (!native) proposal = JSON.parse(m.content)
        else if (tool?.type === 'function' && typeof tool.id === 'string' && tool.id) {
          proposal = {name:tool.function.name,args:JSON.parse(tool.function.arguments)}
        }
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error
      }
      const result = await dispatch(demoSession,proposal,read)
      const correct = result.status === 'ok' && result.action.name === item.expected &&
        (result.action.name === 'listTickets' || result.action.args.id === 'PAY-103')
      let feedback, last
      if (correct) {
        feedback = native ? {role:'tool',tool_call_id:tool.id,content:JSON.stringify(result)} :
          {role:'user',content:'以下为工具结果，请按记录回答。' + JSON.stringify(result)}
        last = await send([...messages,m,feedback],native ? {tools:definitions,tool_choice:'none'} : {})
      }
      const row = {mode,...item,messages,first,result,correct,feedback,last,ms:Math.round(performance.now()-start)}
      results.push(row)
      console.log(mode,item.expected,result.status,correct,last?.message.content)
    }
  }
  writeFileSync('.local/tools.json',JSON.stringify({card,build,window,readyMs,
    templateHash:createHash('sha256').update(template).digest('hex'),base,definitions,actionSchema,results},null,2))
})
