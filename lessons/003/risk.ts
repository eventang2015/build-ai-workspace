import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'

export type Example = {
  id: string, observed: string, waiting: number, late: boolean, finished?: string
}
export const history: Example[] = JSON.parse(readFileSync(new URL('./history.json', import.meta.url), 'utf8'))
export const split = '2026-11-10'

export function classify(waiting: number, threshold: number) {
  return waiting >= threshold
}

export function fit(train: Example[]) {
  // 固定搜索范围，6 表示本题 0 到 5 天内一律不预警。
  const trials = Array.from({ length: 7 }, (_, threshold) => ({
    threshold,
    errors: train.filter(r => classify(r.waiting, threshold) !== r.late).length
  }))
  const best = trials.reduce((a, b) => a.errors <= b.errors ? a : b)
  return { threshold: best.threshold, trials }
}

export function experiment(rows: Example[]) {
  const train: Example[] = []
  const validation: Example[] = []
  const seen = new Set<string>()
  for (const row of rows) {
    if (!row.id || seen.has(row.id)) throw Error('缺少或重复工单编号')
    seen.add(row.id)
    if (!Number.isInteger(row.waiting) || row.waiting < 0 || row.waiting > 5 ||
        typeof row.late !== 'boolean') throw Error('需要 0 至 5 个整天及布尔标签')
    const day = Date.parse(row.observed)
    if (!Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== row.observed) {
      throw Error('观察日期错误')
    }
    if (row.observed < split) {
      if (day + 2 * 86400000 >= Date.parse(split)) throw Error('分界前标签尚未成熟')
      train.push(row)
    } else validation.push(row)
  }
  if (!train.length || !validation.length) throw Error('训练集和验证集都必须非空')
  const model = fit(train)
  function score(group: Example[], threshold: number) {
    const predictions = group.map(({ id, waiting, late }) => ({
      id, waiting, predicted: classify(waiting, threshold), actual: late
    }))
    const fp = predictions.filter(p => p.predicted && !p.actual).map(p => p.id)
    const fn = predictions.filter(p => !p.predicted && p.actual).map(p => p.id)
    return { predictions, fp, fn, errors: fp.length + fn.length }
  }
  return { split, ...model, train: score(train, model.threshold),
    validation: score(validation, model.threshold), baseline: score(validation, 6) }
}

if (import.meta.main) {
  const start = performance.now()
  const data = process.argv.includes('--strip')
    ? history.map(({ finished, ...row }) => row) : history
  const result = experiment(data)
  mkdirSync('.local', { recursive: true })
  const path = process.argv.includes('--strip') ? '.local/risk-stripped.json' : '.local/risk.json'
  writeFileSync(path, JSON.stringify(result, null, 2))
  console.table(result.trials)
  console.table(result.validation.predictions)
  console.log('分界', split, '阈值', result.threshold, '误报', result.validation.fp, '漏报', result.validation.fn)
  console.log('全判正常漏报', result.baseline.fn, '记录', path, '耗时 ms', (performance.now() - start).toFixed(2))
}
