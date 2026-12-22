import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { build, selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { endpoint } from '../../src/model.ts'

const card = selectModel()
const config = {
  model: 'qwen-local', messages: [{ role: 'user', content: 'PAY-103 仍阻塞。请写一句简短的中文交接提醒。' }],
  max_tokens: 48, seed: 42, top_k: 4, top_p: 0.95
}
await withModel(card, async readyMs => {
  const rows = []
  for (const temperature of [0,0,0.9,0.9]) {
    const start = performance.now()
    const response = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      redirect: 'error', body: JSON.stringify({ ...config, temperature }),
      signal: AbortSignal.timeout(60000)
    })
    if (!response.ok) throw Error('HTTP ' + response.status)
    const result = await response.json()
    const choice = result.choices[0]
    const text = choice.message.content
    assert.ok(typeof text === 'string' && text.length > 0)
    const row = { temperature, text, stop: choice.finish_reason, usage: result.usage,
      logprobs: choice.logprobs ?? null, elapsedMs: Math.round(performance.now() - start) }
    rows.push(row)
    console.log(JSON.stringify(row))
  }
  writeFileSync('.local/sampling.json', JSON.stringify({ build, card, readyMs, config, rows }, null, 2))
})
