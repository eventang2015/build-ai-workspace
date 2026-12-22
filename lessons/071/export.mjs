import { blob,nearest,fingerprint } from '../../src/vector.ts'
import { team } from '../../src/library.ts'
import { readableChunks } from '../../src/chunks.ts'
import { settings } from '../../encoder/profile.ts'
import { receivedBy } from '../../src/sharing.ts'
import { ReportDenied } from '../../src/errors.ts'
import { endianness } from 'node:os'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const queries=['交样日期和责任组','退款记录须包含什么']
export async function prepareQueries(encode) {
  return Promise.all(queries.map(async text=>({text,vector:await encode(text)})))
}

// 只复制两份虚构来源。明确列名和数据表，排除账号凭据和会话。
export function migration(db,delivery,query,output) {
  assert.equal(endianness(),'LE')
  const ids=['MIN','REQ']
  const scope={...team,ids}
  const versions=db.prepare(`SELECT s.id,project,audience,active,version,file,hash FROM sources s
    JOIN versions USING(id) WHERE id IN ('MIN','REQ') ORDER BY id`).all()
  assert.deepEqual(versions.map(v=>[v.id,v.version,v.active]),[['MIN',1,1],['REQ',1,1]])
  const pages=db.prepare(`SELECT id,version,page,status,body FROM pages WHERE id IN ('MIN','REQ')
    ORDER BY id,version,page`).all()
  const chunks=readableChunks(db,scope,settings.strategy)
  const embeddings=chunks.map(({key})=>{
    const e=db.prepare('SELECT digest,model,value,dimensions FROM embeddings WHERE key=?').get(key)
    assert.equal(e.model,fingerprint)
    assert.equal(e.dimensions,512)
    assert.equal(e.value.length,2048)
    return {key,...e,value:Buffer.from(e.value).toString('base64')}
  })
  const grants=db.prepare(`SELECT project,user,source,version,allowed,revision FROM evidence_access
    WHERE project='PAY' AND user IN ('陈','周') AND source IN ('MIN','REQ') ORDER BY user,source`).all()
  const checks=[]
  for(const user of ['陈','周']) {
    const visible=grants.filter(g=>g.user===user&&g.allowed===1&&g.version===1).map(g=>g.source)
    assert.deepEqual(visible,user==='陈'?ids:['REQ'])
    let inbox=true
    try {receivedBy(db,user,delivery)} catch(e) {
      if(!(e instanceof ReportDenied)) throw e
      inbox=false
    }
    assert.equal(inbox,user==='陈')
    const lists=query.map(({vector})=>nearest(db,{...team,ids:visible},vector,3)
      .map(({chunk,distance})=>({key:chunk.key,distance})))
    for(const hits of lists) {
      assert.equal(hits.length,3)
      assert.ok(hits.every(h=>visible.includes(h.key.split(':')[0])))
    }
    checks.push({user,visible,inbox,lists})
  }
  const jobs=db.prepare(`SELECT j.id,j.owner,j.delivery,j.origin,j.state,x.digest,r.receipt
    FROM reading_jobs j LEFT JOIN reading_results x ON j.id=x.job
    LEFT JOIN reading_receipts r ON j.id=r.job ORDER BY owner,delivery`).all()
  const data={metric:'cosine',encoding:'float32-le-base64',dimensions:512,model:fingerprint,
    versions,pages,chunks,embeddings,grants,jobs,checks,
    queries:query.map(({text,vector})=>({text,value:blob(vector).toString('base64')}))}
  writeFileSync(output,JSON.stringify(data))
  return {vectors:embeddings.length,checks,jobs}
}
