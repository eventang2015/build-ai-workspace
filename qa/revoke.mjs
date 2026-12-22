import { assets } from '../workbench/workspace.mjs'
import { startTeam } from '../workbench/team.mjs'
import { openEncoder } from '../encoder/runtime.mjs'
import { readParagraphs } from '../workbench/word.mjs'
import { policyVersion } from '../src/downloads.ts'
import { transaction } from '../src/snapshot.ts'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdirSync,mkdtempSync,writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { selectModel,build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { peakBytes } from '../scripts/peak.ts'
import { complete } from '../src/model.ts'
import { properties } from '../src/tokenizer.ts'

mkdirSync('.local',{recursive:true})
const dir=mkdtempSync('.local/revoke-')
const card=selectModel()
await withModel(card,async(readyMs,pid)=>{
  const {window,template}=await properties()
  const templateHash=createHash('sha256').update(template).digest('hex')
  const calls=[],checks=[]
  const engine={mode:'qwen',invoke:async(messages,options)=>{
    const start=performance.now()
    const result=await complete(messages,options)
    calls.push({messages,result,ms:Math.round(performance.now()-start)})
    return result
  }}
  const encoder=await openEncoder()
  const paused=Promise.withResolvers()
  const go=Promise.withResolvers()
  let site
  try {
    site=await startTeam(join(dir,'tenant.sqlite'),engine,{
      tenant:'north',encode:encoder.encode,assets:await assets('north'),
      beforeSend:async key=>{
        if(key==='waiting') {
          paused.resolve()
          await go.promise
        }
      }
    })
    const {db,policy,origin,codes}=site
    let session
    const request=(path,body,headers={})=>fetch(origin+'/api/'+path,{
      redirect:'error',method:body?'POST':'GET',headers:{Origin:origin,
        'Content-Type':'application/json',...(session?{Authorization:'Bearer '+session}:{}),...headers},
      body:body?JSON.stringify(body):undefined})
    async function post(path,body) {
      const response=await request(path,body,{'Idempotency-Key':'freeze'})
      assert.equal(response.status,201,path)
      return response.json()
    }
    session=(await post('login',{handle:'author',password:codes.get('author')})).token
    codes.clear()
    const {id}=await post('tasks',{project:'PAY',documents:['KEEP']})
    const path='tasks/'+id+'/v4'
    const note='撤权演练，只使用虚构资料。'
    const frozen=await post(path,{note})
    const read='documents/'+id+'/4'
    async function readBody(name,status) {
      const response=await request(read)
      assert.equal(response.status,status)
      const body=await response.json()
      if(status===200) assert.equal(body.digest,frozen.digest)
      else assert.deepEqual(body,{statusCode:403,message:'无访问权'})
      checks.push({name,status:response.status,revision:policyVersion(db),cache:policy.stats()})
    }
    async function download(key,status,name=key) {
      const response=await request(path+'/word',undefined,{'X-Download-Id':key})
      assert.equal(response.status,status)
      const bytes=Buffer.from(await response.arrayBuffer())
      if(status===200) {
        assert.equal(response.headers.get('cache-control'),'no-store')
        assert.ok((await readParagraphs(bytes)).includes(note))
      } else {
        assert.equal(response.headers.has('content-disposition'),false)
        assert.match(response.headers.get('content-type'),/json/)
        assert.equal(JSON.parse(bytes.toString()).message,'无访问权')
        assert.doesNotMatch(bytes.toString(),/PK|虚构资料|PAY-103|周报/)
      }
      checks.push({name,status:response.status,revision:policyVersion(db),cache:policy.stats(),
        wordBytes:status===200?bytes.length:0})
      return bytes
    }
    await readBody('before',200)
    const kept=await download('original',200)
    writeFileSync(join(dir,'original.docx'),kept)
    const start=policyVersion(db)
    const pending=download('waiting',403)
    let timer
    try {
      await Promise.race([paused.promise,pending.then(()=>{throw Error('下载提前结束')}),
        new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('未抵达发送前检查点')),30000)})])
    } finally { clearTimeout(timer) }
    assert.deepEqual(policy.stats(),{hits:1,stale:0,size:1})
    checks.push({name:'paused',revision:start,cache:policy.stats()})
    transaction(db,()=>db.prepare("INSERT INTO document_rules VALUES(?,4,'user','林','read','deny')").run(id))
    assert.equal(policyVersion(db),start+1)
    await readBody('revoked',403)
    await download('new',403)
    assert.equal(policy.stats().stale,1)
    go.resolve()
    await pending
    transaction(db,()=>db.prepare("DELETE FROM document_rules WHERE task=? AND version=4 AND subject='林'").run(id))
    assert.equal(policyVersion(db),start+2)
    await readBody('restored',200)
    await download('waiting',403,'replay')
    await download('fresh',200)
    policy.flush()
    await download('waiting',403,'after-flush')
    assert.equal(policy.stats().size,1)
    assert.equal(db.prepare('SELECT count(*) n FROM download_requests').get().n,3)
    assert.equal(calls.length,2)
    const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
    writeFileSync('.local/revoke.json',JSON.stringify({card,build,window,templateHash,readyMs,peak,calls,checks},null,2))
    console.log('REVOKE PASS',checks.length,checks.map(c=>c.status??'hold').join(','),calls.length)
  } finally {
    go.resolve()
    try {await site?.close()} finally {await encoder.close()}
  }
})
