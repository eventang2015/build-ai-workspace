import assert from 'node:assert/strict'

// 教学词表和 3×2 矩阵，行号从 0 开始。这些数全由人指定。
export const words = ['阻塞', '完成', '受阻']
const table = [[1, 0], [0, 1], [2, 0]]

export function lookup(id: number) {
  if (!Number.isInteger(id) || !table[id]) throw Error('词表没有这个编号')
  return table[id].slice()
}

export function dot(a: number[], b: number[]) {
  if (!a.length || a.length !== b.length) throw Error('需要等长的非空向量')
  if (!a.every(Number.isFinite) || !b.every(Number.isFinite)) throw Error('分量必须有限')
  return a.reduce((sum, value, i) => sum + value * b[i], 0)
}

export function cosine(a: number[], b: number[]) {
  const product = dot(a, b)
  const length = Math.hypot(...a) * Math.hypot(...b)
  if (length === 0) throw Error('零向量没有方向')
  return product / length
}

if (import.meta.main) {
  const start = performance.now()
  const [a,b,c] = words.map((word, id) => {
    const row = lookup(id)
    console.log(id, word, row)
    return row
  })
  for (const other of [b,c,[4,0],[-2,0]]) {
    console.log(a, '对', other, '点积', dot(a, other), '余弦', cosine(a, other))
  }
  assert.throws(() => cosine(a, [0,0]), /零向量/)
  console.log('已拒绝零向量，耗时 ms', (performance.now() - start).toFixed(2))
}
