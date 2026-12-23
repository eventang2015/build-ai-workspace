import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

// 沿用 024 已锁定的 Zod，无需启动 LangChain 或推理服务。
const { z }=createRequire(new URL('../../framework/package.json',import.meta.url))('zod')
const text=z.string().refine(value=>value.trim().length>0,'缺少题面或理由')
const score=z.number().int().min(0).max(2)
const paper=z.strictObject({id:text,sentence:text,score,quote:text,why:text})
const decision=z.strictObject({id:text,final:score,why:text})
const read=file=>JSON.parse(readFileSync(file,'utf8'))

export function compare(a,b,decisions,size=2){
  const papers=z.array(paper).length(size)
  const [left,right,end]=z.tuple([papers,papers,z.array(decision).length(size)]).parse([a,b,decisions])
  function index(rows){
    const byId=new Map(rows.map(row=>[row.id,row]))
    assert.equal(byId.size,size,'题号重复')
    return byId
  }
  const first=index(left),second=index(right),final=index(end)
  const disputed=[]
  for(const [id,row] of first){
    assert.ok(second.has(id) && final.has(id),'题号不齐')
    const other=second.get(id)
    assert.equal(row.sentence,other.sentence,'题面不同')
    if(row.score!==other.score) disputed.push(id)
  }
  return disputed
}

if(import.meta.main){
  const args=process.argv.slice(2)
  if(args.length){
    const paths=z.tuple([text,text,text]).parse(args)
    const [a,b,d]=paths.map(read)
    console.log('disputed',compare(a,b,d))
  }else{
    const {items}=read(new URL('grading.json',import.meta.url))
    const papers=read(new URL('papers.json',import.meta.url))
    // 老样例没有评委原话，用原句和明确占位说明，仅测试比对流程。
    const sample=i=>items.map(r=>({id:r.id,sentence:papers.find(p=>p.id===r.id).handoff,
      score:r.scores[i],quote:'旧样例未记录短语',why:'旧样例未记录评委理由'}))
    const end=items.map(({id,final,why})=>({id,final,why}))
    const disputed=compare(sample(0),sample(1),end,5)
    assert.deepEqual(disputed,['P8'])
    console.log('固定练习 disputed',disputed)
  }
}
