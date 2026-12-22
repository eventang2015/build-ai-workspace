import { mkdirSync, writeFileSync } from 'node:fs'

// [待处理件数, 实际总工时]，训练和验证使用独立批次。
type Batch = [number, number]
export const train: Batch[] = [[1, 2], [2, 4]]
export const validation: Batch[] = [[3, 4.5]]

export function predict(weight: number, items: number) {
  return weight * items
}

export function loss(weight: number, batches: Batch[]) {
  return batches.reduce((sum, [x, y]) => sum + (predict(weight, x) - y) ** 2, 0) / batches.length
}

export function slope(weight: number, delta = 0.01) {
  return (loss(weight + delta, train) - loss(weight - delta, train)) / (2 * delta)
}

export function curve(rate: number) {
  if (!Number.isFinite(rate) || rate <= 0) throw Error('学习率应为正有限数')
  let weight = 1
  const points = []
  for (let epoch = 0; epoch <= 5; epoch++) {
    const point = { epoch, weight, training: loss(weight, train), validation: loss(weight, validation) }
    if (!Object.values(point).every(Number.isFinite)) throw Error('数值溢出')
    points.push(point)
    if (epoch < 5) weight = weight - rate * slope(weight)
  }
  return points
}

if (import.meta.main) {
  const start = performance.now()
  const slow = curve(0.1)
  const fast = curve(0.5)
  const fixed = slow[1].weight
  console.log('左右损失', loss(0.99, train).toFixed(5), loss(1.01, train).toFixed(5), '斜率', slope(1).toFixed(4))
  for (const run of [slow, fast]) {
    console.table(run.map(row => Object.fromEntries(
      Object.entries(row).map(([key, value]) => [key, +value.toFixed(6)]))))
  }
  console.log('推理 4 件与 6 件', predict(fixed, 4).toFixed(2), predict(fixed, 6).toFixed(2))
  mkdirSync('.local', { recursive: true })
  writeFileSync('.local/hours.json', JSON.stringify({ train, validation, rates: { '0.1': slow, '0.5': fast } }, null, 2))
  console.log('记录 .local/hours.json，耗时 ms', (performance.now() - start).toFixed(2))
}
