import assert from 'node:assert/strict'
import { mkdirSync,writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { selectModel,build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { properties,measureChat } from '../src/tokenizer.ts'
import { complete,endpoint } from '../src/model.ts'
import { peakBytes } from '../scripts/peak.ts'
import { openEncoder } from '../encoder/runtime.mjs'
import { openVectors,embedScope,nearest,blob,fingerprint } from '../src/vector.ts'
import { team } from '../src/library.ts'
import { query,expected,prepareRankCorpus } from '../lessons/033/sample.ts'
import { plan,pack,trace,verify,options,seeds } from '../lessons/086/score.ts'

const sha=data=>createHash('sha256').update(data).digest('hex')
mkdirSync('.local',{recursive:true})
const start=performance.now()
const db=openVectors(':memory:')
try {
  await prepareRankCorpus(db)
  const encoder=await openEncoder()
  let vector
  try {
    await embedScope(db,team,encoder.encode)
    vector=await encoder.encode(query)
  } finally {await encoder.close()}
  db.exec('PRAGMA query_only=ON')
  const queryHash=sha(blob(vector))
  const indexHash=sha(JSON.stringify(db.prepare('SELECT key,digest,model,hex(value) AS value FROM embeddings ORDER BY key').all()))
  const rank=k=>nearest(db,team,vector,k).map(h=>h.chunk)
  const two=rank(2)
  assert.equal(two[1].key,expected,'先核对 034 的向量排名')
  const prepareMs=Math.round(performance.now()-start)
  const card=selectModel()
  await withModel(card,async(readyMs,pid)=>{
    const {window,template}=await properties()
    assert.ok(window>=512+options.maxTokens)
    const templateHash=sha(template)
    const narrow=(await pack(two.slice(0,1),512,measureChat)).input
    const rows=[],calls=[]
    for(const seed of seeds) for(const profile of plan(narrow)) {
      const {k,budget,temperature}=profile
      const begin=performance.now()
      const ranked=rank(k)
      const packed=await pack(ranked,budget,measureChat)
      const setupMs=Math.round(performance.now()-begin)
      const send=async(url,init)=>{
        assert.equal(url,endpoint)
        const request=JSON.parse(init.body)
        assert.deepEqual(request.messages,packed.messages)
        return fetch(url,{...init,body:JSON.stringify({...request,seed,temperature,cache_prompt:false})})
      }
      const t=performance.now()
      const result=await complete(packed.messages,options,60000,send)
      const ms=Math.round(performance.now()-t)
      assert.equal(result.usage.prompt_tokens_details?.cached_tokens,0)
      calls.push({profile,seed,ranked,...packed,result,ms,setupMs})
      rows.push({...profile,seed,ms,setupMs,...trace(ranked,packed,result)})
    }
    const peak=process.platform==='win32'||process.platform==='linux'?peakBytes(pid):null
    const proof={cache_prompt:false,queryHash,indexHash,fingerprint,prepareMs,build,weight:card.sha256,templateHash,window,rows}
    writeFileSync('.local/probes.json',JSON.stringify({card,readyMs,peak,templateHash,calls,proof},null,2))
    console.table(verify(proof))
    console.log('PROBES PASS',rows.length,rows[1].first,rows[2].first)
  })
} finally {db.close()}
