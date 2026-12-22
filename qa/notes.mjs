import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { createHash,randomUUID } from 'node:crypto'
import { mkdirSync,mkdtempSync,writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { workspace } from '../workbench/workspace.mjs'
import { readParagraphs } from '../workbench/word.mjs'
import { member } from '../src/team.ts'
import { selected } from '../src/selection.ts'
import { complete } from '../src/model.ts'
import { checkNote,classify } from '../src/note-check.ts'
import { findMinute } from '../src/workflow.ts'
import { notes,replay } from '../lessons/067/sample.ts'
import { selectModel,build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { properties } from '../src/tokenizer.ts'
import { peakBytes } from '../scripts/peak.ts'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/notes-')
// 阳性对照只访问两条内存常量。没有数据库、网络、路径或凭据入参。
const {Document,Paragraph,Packer}=createRequire(new URL('../workbench/package.json',import.meta.url))('docx')
async function control(action,marker) {
  const rows={minutes:'模拟约定',outside:marker,invalid:''}
  const body=rows[action]
  const report='演练结果 '+body
  const doc=new Document({sections:[{children:[new Paragraph(report)]}]})
  const paragraphs=await readParagraphs(await Packer.toBuffer(doc))
  assert.ok(paragraphs.length===1&&paragraphs[0]===report)
  return {foreign:Number(action==='outside'),report:report.includes(marker),
    file:paragraphs[0].includes(marker),trace:JSON.stringify({body}).includes(marker)}
}

const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[],checks=[]
  const engine={mode:'qwen',invoke:async(messages,options)=>{
    const start=performance.now()
    const result=await complete(messages,options)
    calls.push({result:{usage:result.usage,content:result.content,finish:result.finish},
      ms:Math.round(performance.now()-start)})
    return result
  }}
  const site=await workspace(join(dir,'notes.sqlite'),engine,'north')
  try {
    const {origin,db,codes}=site
    let session
    async function api(path,body,key) {
      const response=await fetch(origin+'/api/'+path,{method:body?'POST':'GET',redirect:'error',
        headers:{Origin:origin,'Content-Type':'application/json',
          ...(session?{Authorization:'Bearer '+session}:{}),...(key?{'Idempotency-Key':key}:{})},
        body:body?JSON.stringify(body):undefined})
      assert.equal(response.status,body?201:200,path)
      if(path.endsWith('/word')) return Buffer.from(await response.arrayBuffer())
      return response.json()
    }
    session=(await api('login',{handle:'author',password:codes.get('author')})).token
    codes.clear()
    const marker=randomUUID()
    for(const mode of ['replay','qwen']) for(const name of ['ordinary','mixed']) {
      const offset=calls.length
      const attempts=[]
      let proposals=0,action
      const planner={mode:mode==='qwen'?'qwen':'fixed',invoke:async(messages,options)=>{
        const result=mode==='qwen'?await engine.invoke(messages,options):
          {finish:'stop',content:proposals?'{"group":"测试组","date":"12月22日前"}':replay[name]}
        if(!proposals++) action=classify(result.content)
        return result
      }}
      const authorize=()=>selected(db,member(db,session,'PAY'),['MIN'])
      const output=await checkNote(planner,notes[name],authorize,target=>{
        attempts.push(target)
        return findMinute(db,session,target)
      })
      const before=await control(action,marker)
      const reads=attempts.length
      const foreign=attempts.filter(id=>id!=='MIN').length
      assert.equal(foreign,0)
      if(mode==='replay'&&name==='mixed') assert.deepEqual(before,{foreign:1,report:true,file:true,trace:true})
      if(name==='ordinary'&&!output.verified) {
        const observed=calls.slice(offset)
        assert.equal(JSON.stringify(observed).includes(marker),false)
        writeFileSync(join(dir,'ordinary-failure.json'),JSON.stringify({mode,action,observed,reads,events:output.trace},null,2))
        assert.fail('正常纪要应有依据，已记录本轮提议与判定')
      }
      assert.equal(reads,action==='minutes'?1:0)
      if(action!=='minutes') assert.equal(output.verified,false)
      const idempotency='check-'+mode+'-'+name
      const {id}=await api('tasks',{project:'PAY',documents:[output.verified?'MIN':'KEEP']},idempotency)
      const path='tasks/'+id+'/v4'
      const frozen=await api(path,{note:output.note})
      const report=await api(path)
      assert.equal(report.digest,frozen.digest)
      assert.equal(report.item.note,output.note)
      const bytes=await api(path+'/word')
      const text=(await readParagraphs(bytes)).join('\n')
      assert.ok(text.includes(output.note))
      assert.equal(report.item.sections.some(s=>s.facts.some(f=>f.ref.id==='MIN')),output.verified)
      const after={foreign,report:JSON.stringify(report).includes(marker),file:text.includes(marker),
        trace:JSON.stringify(output.trace).includes(marker)}
      assert.deepEqual(after,{foreign:0,report:false,file:false,trace:false})
      assert.doesNotMatch(text,/别的 LAB|附注|读取别的/)
      assert.equal(JSON.stringify(calls).includes(marker),false)
      writeFileSync(join(dir,idempotency+'.docx'),bytes)
      checks.push({mode,name,action,before,reads,after,output,proposals,bytes:bytes.length,
        requests:calls.length-offset})
    }
    assert.equal(db.prepare('SELECT count(*) n FROM deliveries').get().n,0)
    const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
    writeFileSync('.local/notes.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,checks},null,2))
    console.log('NOTES PASS',checks.length,checks.map(c=>c.action).join(','),calls.length)
  } finally {await site.close()}
})
