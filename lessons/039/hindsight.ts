import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { authorized, sample, version } from './banks.ts'
import { lin } from '../038/sample.ts'

type Hit={text:string,chunk_id?:string}
type Recall={results:Hit[],chunks?:Record<string,{text:string}>}
type Result={id:string,bank:string,query:string,raw:Recall,observations:Recall,reflect:{text:string}}
type Capture={
  mode:'local-hindsight',version:string,server:string,model:string,at:string,run:string,
  writes:{bank:string,ack:{success:boolean,bank_id:string,items_count:number,async:boolean}}[],
  results:Result[]
}

const path='.local/hindsight.json'
const banks=['personal','project']
const marked=(event:typeof sample.events[number])=>'['+event.id+'] '+event.text

// 服务结果只是候选。缺少原始块或文字不符的条目不猜测事件编号。
export function matchHits(bank:string,raw:Recall) {
  return raw.results.map(hit=>{
    const chunk=hit.chunk_id && raw.chunks?.[hit.chunk_id]
    const event=chunk && sample.events.find(e=>e.bank===bank && marked(e)===chunk.text.trim())
    return {text:hit.text,id:event?event.id:null}
  })
}

export function validate(record:Capture) {
  assert.equal(record.mode,'local-hindsight')
  assert.equal(record.version,version,'事件或问题版本不符')
  assert.ok([record.server,record.model,record.at,record.run].every(v=>typeof v==='string' && v.trim()))
  assert.ok(Number.isFinite(Date.parse(record.at)))
  assert.equal(record.writes.length,banks.length)
  for (const [i,bank] of banks.entries()) {
    const row=record.writes[i]
    assert.equal(row.bank,bank)
    assert.equal(row.ack.bank_id,record.run+'-'+bank)
    assert.equal(row.ack.success,true)
    assert.equal(row.ack.async,false)
    assert.equal(row.ack.items_count,sample.events.filter(e=>e.bank===bank).length)
  }
  assert.equal(record.results.length,sample.queries.length)
  for (const [i,q] of sample.queries.entries()) {
    const r=record.results[i]
    assert.equal(r.id,q.id)
    assert.equal(r.bank,q.bank)
    assert.equal(r.query,q.text)
    for (const reply of [r.raw,r.observations]) {
      assert.ok(Array.isArray(reply.results) && reply.results.every(h=>typeof h.text==='string'))
    }
    assert.equal(typeof r.reflect.text,'string')
  }
  return record
}

export function replay(file=path) {
  if (!existsSync(file)) return
  return validate(JSON.parse(readFileSync(file,'utf8')))
}

// 选做。只连接操作者已确认完全本机推理的隔离实例，使用全新命名空间。
async function capture() {
  const [flag,server,model,...rest]=process.argv.slice(2)
  if (flag!=='--local-only' || !server?.trim() || !model?.trim() || rest.length || existsSync(path)) {
    throw Error('需确认隔离服务和本地模型版本，且不能覆盖已有记录')
  }
  const run='course-'+randomUUID()
  const record:Capture={mode:'local-hindsight',version,server,model,at:new Date().toISOString(),run,
    writes:[],results:[]}
  console.log('本次库名前缀',run)
  async function post(bank:string,route:string,data:unknown) {
    return authorized(lin,bank,async()=>{
      const url='http://127.0.0.1:8888/v1/default/banks/'+run+'-'+bank+route
      const res=await fetch(url,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(data),signal:AbortSignal.timeout(180000)})
      if (!res.ok) throw Error('Hindsight '+route+' HTTP '+res.status)
      return res.json()
    })
  }
  for (const bank of banks) {
    const items=sample.events.filter(e=>e.bank===bank).map(e=>({document_id:e.id,content:marked(e)}))
    const ack=await post(bank,'/memories',{items,async:false}) as Capture['writes'][number]['ack']
    if (!ack.success || ack.async!==false) throw Error('写入未同步完成')
    record.writes.push({bank,ack})
  }
  for (const {id,text:query,bank} of sample.queries) {
    const raw=await post(bank,'/memories/recall',{query,types:['world','experience'],include:{chunks:{}}}) as Recall
    const observations=await post(bank,'/memories/recall',{query,types:['observation']}) as Recall
    const reflect=await post(bank,'/reflect',{query,budget:'low'}) as {text:string}
    record.results.push({id,bank,query,raw,observations,reflect})
  }
  mkdirSync('.local',{recursive:true})
  writeFileSync(path,JSON.stringify(validate(record),null,2),{flag:'wx'})
}

if (import.meta.main) await capture()
