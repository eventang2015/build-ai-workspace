import assert from 'node:assert/strict'
import { createHook } from 'node:async_hooks'
import { mkdirSync,mkdtempSync,writeFileSync,readdirSync,readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { selectModel,build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { peakBytes } from '../scripts/peak.ts'
import { properties } from '../src/tokenizer.ts'
import { initEditions } from '../src/editions.ts'
import { initAccess } from '../src/access.ts'
import { openTeam } from '../src/team.ts'
import { localIdentity } from '../workbench/identity.mjs'
import { permission } from '../src/snapshot.ts'
import { InvalidRequest,ReportDenied } from '../src/errors.ts'
import { begin,source,schema,codeEnabled } from '../src/analysis.ts'
import { gateway } from '../src/gateway.ts'
import denied from '../lessons/096/denied.json' with {type:'json'}

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/analysis-')
const db=openTeam(':memory:')
let children=0
const watch=createHook({init(_,type){if(type==='PROCESSWRAP') children++}})
try {
  initEditions(db)
  initAccess(db)
  const {codes,signIn}=await localIdentity(db,'north')
  const account=async handle=>signIn({body:{handle,password:codes.get(handle)},query:{}})
  const {token,user}=await account('author')
  const guest=await account('guest')
  codes.clear()
  const who={project:'PAY',user}
  permission(db,who,source,1,true)
  const card=selectModel()
  watch.enable()
  await withModel(card,async(readyMs,pid)=>{
    const {window,template}=await properties()
    const templateHash=createHash('sha256').update(template).digest('hex')
    const calls=[],reports=[]
    // 此前的计数包括启动受信的推理服务。只在服务已就绪之后观察分析操作。
    const startup=children
    assert.ok(startup>0)
    assert.equal(codeEnabled,false)
    const task=begin(db,token,'统计状态')
    const save=(task,proposal,file)=>{
      const output=task.run(proposal)
      const bytes=task.deliver(output)
      writeFileSync(join(dir,file),bytes,{flag:'wx'})
      const saved=readFileSync(join(dir,file),'utf8')
      assert.deepEqual(task.deliver(saved),bytes)
      return JSON.parse(saved)
    }
    for(const input of denied)
      assert.throws(()=>save(task,input,'denied.json'),InvalidRequest)
    assert.throws(()=>begin(db,guest.token,'统计状态'),ReportDenied)
    const valid=task.run({operation:'统计状态'})
    assert.throws(()=>task.deliver(valid.replace('"done":2','"done":3')),/复核失败/)
    permission(db,who,source,1,false)
    assert.throws(()=>task.deliver(valid),ReportDenied)
    const afterDenials={processes:children-startup,files:readdirSync(dir)}
    assert.deepEqual(afterDenials,{processes:0,files:[]})
    permission(db,who,source,1,true)
    for(const [intent,question,file,expected] of [
      ['统计状态','请分别给出本批完成数和阻塞数。','summary.json',{done:2,blocked:1}],
      ['列出阻塞','我只需要被阻塞的工单编号清单。','blocked.json',['PAY-103']]
    ]) {
      const job=begin(db,token,intent)
      const messages=[{role:'system',content:'按用户需求选择一个操作。统计状态返回各状态数量。列出阻塞返回阻塞编号。只输出 JSON。'},
        {role:'user',content:question}]
      const model=gateway({kind:'chat',scope:'restricted',policy:'fixed',tokens:2048,attempts:1},
        ()=>begin(db,token,intent))
      const start=performance.now()
      const result=await model.invoke(messages,{schema,maxTokens:64})
      calls.push({messages,result,ms:Math.round(performance.now()-start)})
      const delivered=save(job,JSON.parse(result.content),file)
      assert.deepEqual(delivered.data,expected)
      reports.push({intent,raw:result.content,delivered,file})
    }
    assert.deepEqual(readdirSync(dir).sort(),['blocked.json','summary.json'])
    const during=children-startup
    assert.equal(during,0)
    watch.disable()
    const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
    const proof={codeEnabled,startup,afterDenials,during,rejected:denied.length,guest:'拒绝',changed:'拒绝',revoked:'拒绝',reports}
    writeFileSync('.local/analysis.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,proof},null,2))
    console.log('ANALYSIS PASS',denied.length,afterDenials.files.length,during,reports.length)
  })
} finally {
  watch.disable()
  db.close()
}
