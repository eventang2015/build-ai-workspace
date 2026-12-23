import assert from 'node:assert/strict'
import { cosine, dot } from './vectors.ts'

const flip = ([a,b]:number[])=>[b,a]
const query=[1,0], items=[[3,4],[2,0]]
function scores(q:number[],rows:number[][]) {
  return rows.map((r,i)=>({name:['甲','乙'][i],dot:dot(q,r),cos:cosine(q,r)}))
    .sort((a,b)=>b.cos-a.cos)
}
const original=scores(query,items)
const both=scores(flip(query),items.map(flip))
const one=scores(flip(query),items)
for (const rows of [original,both,one]) console.table(rows)
assert.deepEqual(original,both)
assert.equal(original[0].name,'乙')
assert.equal(one[0].name,'甲')
