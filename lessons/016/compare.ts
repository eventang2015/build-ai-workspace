import { writeFileSync } from 'node:fs'
import { build, selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { readTickets } from '../../src/report.ts'
import { makeDraft, schema } from '../../src/draft.ts'
import { complete } from '../../src/model.ts'

const rows = readTickets('lessons/000/pay.json')
const card = selectModel()
await withModel(card, async readyMs => {
  const results = []
  for (const mode of ['plain','schema']) {
    const result = await makeDraft(rows, async messages => {
      const reply = await complete(messages, { maxTokens: 256, schema: mode === 'schema' ? schema : undefined })
      return reply.content
    })
    results.push({ mode, ...result })
    const first = result.attempts[0]
    console.log(mode, '首次格式', first.format, '首次事实通过', 'markdown' in first,
      '调用', result.attempts.length, '最终通过', !!result.markdown)
    console.log(result.markdown ?? '停止，未生成私稿')
    writeFileSync('.local/draft.json', JSON.stringify({ card, build, readyMs,
      temperature: 0, maxTokens: 256, rows, schema, results }, null, 2))
  }
})
