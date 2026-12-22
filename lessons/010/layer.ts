import { lookup, dot } from '../008/vectors.ts'
import { mix, softmax } from '../009/weights.ts'
import assert from 'node:assert/strict'

// 行向量右乘矩阵，这里把每个矩阵按列列出，便于求点积。
const query = [[1,0], [0,1]]
const key = [[1,0], [0,1]]
const value = [[0,1], [1,0]]
const up = [[1,0], [0,1], [1,-1]]
const down = [[0.5,0,0.5], [0,0.5,0]]
const head = [[1,0], [0,1], [1,-1], [-1,0]]

function project(x: number[], columns: number[][]) {
  return columns.map(column => dot(x, column))
}

export function layer(ids: number[], causal = true) {
  const inputs = ids.map((id, i) => {
    const [x,y] = lookup(id)
    return [x, y + i / 2]
  })
  const keys = inputs.map(x => project(x, key))
  const values = inputs.map(x => project(x, value))
  return inputs.map((x, i) => {
    const q = project(x, query)
    const scores = keys.map(k => dot(q,k) / Math.sqrt(q.length))
    const mask = keys.map((_, j) => !causal || j <= i)
    const { weights } = softmax(scores, mask)
    const context = mix(weights, values)
    const residual = x.map((v,j) => v + context[j])
    const hidden = project(residual, up).map(v => Math.max(0, v))
    const update = project(hidden, down)
    const output = residual.map((v,j) => v + update[j])
    const logits = project(output, head)
    return { x, q, scores, mask, weights, context, residual, hidden, output, logits,
      probabilities: softmax(logits).weights }
  })
}

if (import.meta.main) {
  const start = performance.now()
  const before = layer([0,1,2])
  const after = layer([0,1,0])
  const prefix = (rows: typeof before) => rows.slice(0,2).map(r => r.output)
  console.log('第二个位置', before[1])
  console.log('修改前', prefix(before), '修改后', prefix(after))
  assert.deepEqual(prefix(before), prefix(after))
  assert.notDeepEqual(prefix(layer([0,1,2], false)), prefix(layer([0,1,0], false)))
  console.log('撤去因果掩码后，前文受未来影响。耗时 ms', (performance.now() - start).toFixed(2))
}
