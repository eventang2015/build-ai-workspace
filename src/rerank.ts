import { createHash } from 'node:crypto'
import type { Chunk } from './chunks.ts'
import { terms } from './bm25.ts'
import { fingerprint } from './vector.ts'
import card from '../encoder/reranker.json' with {type:'json'}
import manifest from '../encoder/package.json' with {type:'json'}

export const scorer = {card,transformers:manifest.dependencies['@huggingface/transformers'],
  dtype:'q8',device:'cpu',pair:'query,text',maxPositions:512,batch:1} as const
type Candidate = {chunk:Chunk,score:number}
type Scores = {snapshot:string,rows:{key:string,text:string,version:number,valid:boolean,logit:number}[]}
export type Eligibility = (chunk:Chunk) => boolean

export function byRule(query:string,items:Candidate[],current:Eligibility) {
  const ids = terms(query).filter(t=>/^[a-z]+-\d+$/.test(t))
  return items.map(({chunk,score},i) => {
    const tokens = new Set(terms(chunk.text))
    const exact = ids.length>0 && ids.every(id=>tokens.has(id))
    const valid = current(chunk)
    const priority = (valid?2:0)+(exact?1:0)
    return {key:chunk.key,valid,exact,priority,score,rank:i+1}
  }).sort((a,b)=>b.priority-a.priority || a.rank-b.rank)
}

export function snapshot(query:string,items:Candidate[],current:Eligibility) {
  const candidates = items.map(({chunk:c})=>[c.key,c.version,c.text,current(c)])
  if (new Set(candidates.map(c=>c[0])).size!==items.length) throw Error('重复候选')
  candidates.sort((a,b)=>String(a[0])<String(b[0])?-1:a[0]===b[0]?0:1)
  return createHash('sha256').update(JSON.stringify({scorer,fingerprint,query,candidates})).digest('hex')
}

export function replay(query:string,items:Candidate[],current:Eligibility,scores:Scores) {
  if (scores.snapshot!==snapshot(query,items,current)) throw Error('问题、模型或候选版本不符')
  const values = new Map(scores.rows.map(r=>[r.key,r]))
  if (values.size!==items.length || values.size!==scores.rows.length) throw Error('分数数量或编号重复')
  return items.map(({chunk}) => {
    const row = values.get(chunk.key)
    if (!row || row.version!==chunk.version || row.text!==chunk.text || row.valid!==current(chunk)) {
      throw Error('候选身份或正文不符')
    }
    const {logit} = row
    if (typeof logit!=='number' || !Number.isFinite(logit)) throw Error('候选分数缺失或无效')
    return {key:chunk.key,valid:current(chunk),logit,score:1/(1+Math.exp(-logit))}
  }).sort((a,b)=>b.logit-a.logit || (a.key<b.key?-1:a.key>b.key?1:0))
}
