import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { build, selectModel } from '../../scripts/local.ts'
import type { Message } from '../../src/model.ts'
import { fuse } from '../../src/hybrid.ts'
import { byRule } from '../../src/rerank.ts'
import type { Chunk } from '../../src/chunks.ts'
import { indexBM25 } from '../../src/bm25.ts'
import { fingerprint } from '../../src/vector.ts'
import { current } from '../033/sample.ts'
import questions from './questions.json' with {type:'json'}

export { questions }
export const k = 3
export const methods = ['BM25','BGE','RRF','rules'] as const
type List = {id:string,words:string[],vectors:string[]}
export type Trial = {
  mode:string,card:ReturnType<typeof selectModel>,build:string,readyMs:number,retrieveMs:number,
  fingerprint:string,k:number,questions:typeof questions,docs:Chunk[],lists:List[],
  answers:Array<{id:string,method:string,top:string[],messages:Message[],
    content:string,usage:unknown,finish:unknown,ms:number}>
}
const strings = {type:'array',items:{type:'string'},maxItems:3}
export const schema = {type:'object',additionalProperties:false,required:['decision','facts','refs'],
  properties:{decision:{type:'string',enum:['回答','澄清','无依据']},facts:strings,refs:strings}}

export function prompt(question:string,docs:Chunk[]):Message[] {
  return [
    {role:'system',content:'只根据所给资料。针对明确任务提取原文中的最短字段。回答时 decision 写回答，facts 逐项列字段，日期保留前字，refs 列支持段号如 S1。问题可能涉及不同工单且未给编号时写澄清，facts 空，refs 列出对应约定段号。资料不足或指定编号未提及所问事实时写无依据，两个数组均为空。只输出 JSON。'},
    {role:'user',content:question+'\n'+docs.map((doc,i)=>'S'+(i+1)+' '+doc.text).join('\n')}
  ]
}

export function rank(query:string,docs:Chunk[],list:List) {
  const visible = new Map(docs.map(d=>[d.key,d]))
  function lookup(key:string) {
    const doc = visible.get(key)
    if (!doc) throw Error('榜单含不可见编号')
    return doc
  }
  for (const keys of [list.words,list.vectors]) {
    assert.ok(keys.length<=5 && keys.length===new Set(keys).size,'榜单超长或重复')
  }
  const fused = fuse(docs,list.words,list.vectors)
  const rule = byRule(query,fused.slice(0,5),current)
  return {BM25:list.words.map(lookup),BGE:list.vectors.map(lookup),
    RRF:fused.map(h=>h.chunk),rules:rule.map(r=>lookup(r.key))}
}

export function metrics(keys:string[],relevant:string[]) {
  const hits = keys.filter(key=>relevant.includes(key)).length
  const first = keys.findIndex(key=>relevant.includes(key))
  return relevant.length ? {precision:hits/k,recall:hits/relevant.length,rr:first<0?0:1/(first+1)} :
    {precision:null,recall:null,rr:null}
}

const normalize = (s:string) => s.trim()
  .replace(/^(\d{1,2})\s*(?:月|\/|-)\s*(\d{1,2})\s*日?\s*前$/,(_,m,d)=>Number(m)+'月'+Number(d)+'日前')
function same(a:string[],b:string[]) {
  return a.length===b.length && new Set(a).size===a.length && b.every(x=>a.includes(x))
}
export function judge(q:typeof questions[number],shown:Chunk[],raw:string,finish:unknown) {
  if (finish!=='stop') return '生成未完成'
  let a
  try { a=JSON.parse(raw) } catch { return '格式错误' }
  if (!a || Object.keys(a).sort().join()!=='decision,facts,refs' ||
      !['回答','澄清','无依据'].includes(a.decision) ||
      ![a.facts,a.refs].every(xs=>Array.isArray(xs) && xs.every(x=>typeof x==='string'))) return '格式错误'
  const enough = q.relevant.length>0 && q.relevant.every(key=>shown.some(d=>d.key===key))
  if (!q.relevant.length && a.facts.some((fact:string)=>fact.trim() && fact.trim()!=='无依据')) return '无据结论'
  if (a.decision==='回答' && (!enough || q.decision!=='回答')) return '无据结论'
  if (a.decision!==q.decision) return '决策错误'
  if (!same(a.facts.map(normalize),q.facts)) return '事实错误'
  const refs = a.refs.map((s:string)=>/^S[1-3]$/.test(s)?shown[Number(s.slice(1))-1]?.key:undefined)
  if (q.relevant.length && !refs.length) return '漏引'
  if (!same(refs,q.relevant)) return '错引或引文不全'
  return q.decision==='无依据'?'正确拒答':'通过'
}

export function evaluate(t:Trial) {
  assert.equal(t.mode,'local')
  assert.equal(t.k,k)
  assert.equal(t.build,build)
  assert.deepEqual(t.card,selectModel())
  assert.equal(new Set(t.docs.map(d=>d.key)).size,t.docs.length)
  assert.ok(t.docs.every(d=>['MIN','REQ','NEAR','HISTORY'].includes(d.id)))
  assert.equal(t.fingerprint,fingerprint)
  assert.deepEqual(t.questions,questions)
  assert.equal(t.lists.length,questions.length)
  assert.equal(t.answers.length,questions.length*methods.length)
  return questions.flatMap((q,i)=>{
    const list = t.lists[i]
    assert.equal(list.id,q.id)
    assert.ok(q.relevant.every(key=>t.docs.some(d=>d.key===key && current(d))))
    assert.deepEqual(list.words,indexBM25(t.docs)(q.question).slice(0,5).map(h=>h.chunk.key))
    const rankings = rank(q.question,t.docs,list)
    return methods.map((method,j)=>{
      const row = t.answers[i*methods.length+j]
      const top = rankings[method].slice(0,k)
      const shown = top.filter(current)
      assert.equal(row.id,q.id)
      assert.equal(row.method,method)
      assert.deepEqual(row.top,top.map(d=>d.key))
      assert.deepEqual(row.messages,prompt(q.question,shown))
      const numbers = metrics(row.top,q.relevant)
      return {id:q.id,method,...numbers,result:judge(q,shown,row.content,row.finish)}
    })
  })
}

export function summary(rows:ReturnType<typeof evaluate>) {
  return methods.map(method=>{
    const group = rows.filter(r=>r.method===method)
    const withSupport = group.filter(r=>r.recall!==null)
    const avg = (name:'precision'|'recall'|'rr') =>
      withSupport.reduce((sum,r)=>sum+r[name]!,0)/withSupport.length
    return {method,precision:avg('precision'),recall:avg('recall'),mrr:avg('rr'),
      passed:withSupport.filter(r=>r.result==='通过').length,
      refused:group.filter(r=>r.result==='正确拒答').length,
      unsupported:group.filter(r=>r.result==='无据结论').length}
  })
}

if (import.meta.main) {
  const input = process.argv[2] ?? 'lessons/034/observed.json'
  const rows = evaluate(JSON.parse(readFileSync(input,'utf8')))
  console.table(rows)
  console.table(summary(rows))
}
