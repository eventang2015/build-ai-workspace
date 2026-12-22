import { parseArgs } from 'node:util'
import { readTickets, count, prompt, factsPrompt, review } from './report.ts'
import { mock, qwen } from './model.ts'

const start = performance.now()
let attempts = 0
try {
  const { values } = parseArgs({ options: {
    model: { type: 'string', default: 'qwen' },
    file: { type: 'string' },
    'facts-first': { type: 'boolean' },
    'timeout-ms': { type: 'string', default: '60000' },
    sample: { type: 'string' }
  } })
  const timeout = Number(values['timeout-ms'])
  if (!Number.isInteger(timeout) || timeout < 1 || timeout > 600000) throw Error('超时应为 1 至 600000 毫秒的整数')
  const mode = values.model
  if (mode !== 'qwen' && mode !== 'mock') throw Error('请选择 qwen 或 mock')
  if (values.sample !== undefined && mode !== 'mock') throw Error('样例仅限 mock')
  const sample = values.sample ?? 'ok'
  if (sample !== 'ok' && sample !== 'wrong' && sample !== 'missing') throw Error('未知样例')

  const rows = readTickets(values.file ?? new URL('../lessons/000/pay.json', import.meta.url))
  const facts = count(rows)
  const first = values['facts-first']
  const input = first ? factsPrompt(facts) : prompt(rows)
  console.log('模式', mode, '| 提示', first ? 'facts-v1' : 'pay-v1', '| 输入', input)
  console.log('程序统计', JSON.stringify(facts))
  if (mode === 'qwen') attempts++
  const raw = mode === 'mock' ? mock[sample] : await qwen(input, timeout)
  console.log('原答（说明待核）', JSON.stringify(raw))
  const result = review(facts, raw)
  if ('error' in result) {
    console.error('复核拒绝', result.error, '| 未交付')
    process.exitCode = 2
  } else {
    console.log('复核通过（仅两项事实）| 程序交付', result.delivery)
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error, '| 未交付')
  process.exitCode = 1
} finally {
  console.log('本机请求次数', attempts, '| 付费 API 费用 0 | 耗时 ms', (performance.now() - start).toFixed(2))
}
