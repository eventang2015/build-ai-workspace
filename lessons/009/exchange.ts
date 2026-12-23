import assert from 'node:assert/strict'
import { softmax, mix } from './weights.ts'

const scores=[0,Math.log(2),Math.log(3)]
const values=[[1,0],[0,3],[1,2]]
function swap<T>([a,b,c]:T[]) { return [b,a,c] }
function verify(order:number[],rows:number[][],expected:number[]) {
  const {weights}=softmax(order)
  const answer=mix(weights,rows)
  console.log('权重',weights,'结果',answer)
  assert.ok(answer.every((n,i)=>Math.abs(n-expected[i])<1e-12))
  return weights
}
const before=verify(scores,values,[2/3,2])
assert.deepEqual(verify(scores,swap(values),[5/6,1.5]),before)
verify(swap(scores),swap(values),[2/3,2])
