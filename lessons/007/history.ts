import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { endpoint } from '../../src/model.ts'

async function post(path:string, body:object) {
  const res = await fetch(new URL(path,endpoint),{method:'POST',redirect:'error',
    headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(60000)})
  if (!res.ok) throw Error(path+' HTTP '+res.status)
  return res.json()
}
const user={role:'user',content:'PAY-103'}
const history={role:'assistant',content:''}
await withModel(selectModel(),async()=>{
  const results=[]
  for (const messages of [[user],[history,user]]) {
    const {prompt}=await post('/apply-template',{messages,add_generation_prompt:true})
    const {tokens}=await post('/tokenize',{content:prompt,add_special:false,parse_special:true})
    const reply=await post('/v1/chat/completions',{model:'qwen-local',messages,temperature:0,max_tokens:1})
    const row={messages,prompt,tokens,reported:reply.usage?.prompt_tokens}
    results.push(row)
    console.log(JSON.stringify(prompt),'模板',tokens.length,'服务',row.reported)
  }
  writeFileSync('.local/history-cost.json',JSON.stringify(results,null,2))
  for (const row of results) assert.equal(row.tokens.length,row.reported)
  const [before,after]=results
  const difference=after.reported-before.reported
  console.log('输入用量差值',difference,'新增正文长度',history.content.length)
  assert.ok(difference>0,'检查本机模板是否省略了历史角色')
})
