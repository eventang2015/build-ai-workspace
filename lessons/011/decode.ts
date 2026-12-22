import { softmax } from '../009/weights.ts'

const vocab = ['阻塞','待核','。','<结束>']
export const initial = [5,3,1,1].map(Math.log)
const follow: Record<string, number[]> = {
  '阻塞': [1,1,7,1].map(Math.log),
  '待核': [1,1,2,6].map(Math.log),
  '。': [1,1,1,7].map(Math.log)
}
export type Strategy = { temperature: number, k: number, p: number }

export function choose(scores: number[], { temperature, k, p }: Strategy, u: number) {
  if (scores.length !== vocab.length || !scores.every(Number.isFinite)) throw Error('需要四个有限分数')
  if (!Number.isFinite(temperature) || temperature < 0 || !Number.isInteger(k) ||
      k < 1 || k > scores.length || !(p > 0 && p <= 1)) throw Error('策略参数无效')
  const sorted = scores.map((score,id) => ({ score, id, token: vocab[id] }))
    .sort((a,b) => b.score - a.score || a.id - b.id)
  const greedy = temperature === 0
  const kept = sorted.slice(0, greedy ? 1 : k)
  const scaled = kept.map(c => greedy ? 0 : c.score / temperature)
  const probs = softmax(scaled).weights
  let mass = 0
  let end = 0
  while (end < kept.length && mass < p) mass += probs[end++]
  const candidates = kept.slice(0,end).map((c,i) => ({ ...c, probability: probs[i] / mass }))
  if (!greedy && !(u >= 0 && u < 1)) throw Error('需要 [0,1) 随机数')
  let cumulative = 0
  const selected = candidates.find(c => (cumulative += c.probability) > (greedy ? 0 : u)) ?? candidates.at(-1)!
  return { scores, candidates, u: greedy ? null : u, selected: selected.token }
}

export function decode(strategy: Strategy, draws: number[], budget: number) {
  if (!Number.isInteger(budget) || budget < 0) throw Error('预算应为非负整数')
  const generated: string[] = []
  const steps = []
  for (let i = 0; i < budget; i++) {
    const scores = i ? follow[generated[i - 1]] : initial
    const step = choose(scores, strategy, draws[i])
    steps.push({ prefix: generated.join(''), ...step })
    if (step.selected === '<结束>') return { steps, text: generated.join(''), stop: '结束标记' }
    generated.push(step.selected)
  }
  return { steps, text: generated.join(''), stop: '预算耗尽' }
}

if (import.meta.main) {
  const start = performance.now()
  for (const strategy of [{ temperature: 0, k: 4, p: 1 }, { temperature: 1, k: 3, p: 0.8 }]) {
    console.log(JSON.stringify(decode(strategy, [0.7,0.2,0.1], 3), null, 2))
  }
  console.log('仅有一步', decode({ temperature: 0, k: 4, p: 1 }, [], 1).stop)
  console.log('耗时 ms', (performance.now() - start).toFixed(2))
}
