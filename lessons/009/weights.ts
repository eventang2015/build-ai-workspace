import assert from 'node:assert/strict'

export function softmax(scores: number[], visible = scores.map(() => true)) {
  if (scores.length !== visible.length) throw Error('位置与掩码长度不同')
  const active = scores.filter((_, i) => visible[i])
  if (!active.length) throw Error('没有可用位置')
  if (!active.every(Number.isFinite)) throw Error('可见分数必须有限')
  const max = active.reduce((a, b) => Math.max(a, b))
  const shifted = scores.map((score, i) => visible[i] ? score - max : null)
  const exp = shifted.map(s => s === null ? 0 : Math.exp(s))
  const sum = exp.reduce((a, b) => a + b, 0)
  return { max, shifted, exp, sum, weights: exp.map(value => value / sum) }
}

export function mix(weights: number[], values: number[][]) {
  if (!values[0]?.length || weights.length !== values.length ||
      values.some(row => row.length !== values[0].length || !row.every(Number.isFinite))) {
    throw Error('每个位置需有等维有限向量')
  }
  if (!weights.every(w => Number.isFinite(w) && w >= 0) ||
      Math.abs(weights.reduce((s, w) => s + w, 0) - 1) > 1e-9) throw Error('需要归一化权重')
  return values[0].map((_, j) => weights.reduce((s, w, i) => s + w * values[i][j], 0))
}

if (import.meta.main) {
  const start = performance.now()
  const scores = [0, Math.log(2), Math.log(3)]
  const values = [[1,0], [0,3], [1,2]]
  for (const mask of [[true,true,true], [true,true,false]]) {
    const result = softmax(scores, mask)
    console.log(mask, result, '加权结果', mix(result.weights, values))
  }
  assert.throws(() => softmax(scores, [false,false,false]), /没有可用位置/)
  console.log('全部屏蔽已停止，耗时 ms', (performance.now() - start).toFixed(2))
}
