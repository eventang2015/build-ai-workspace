import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { selectModel, build } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { complete } from '../../src/model.ts'
import { properties } from '../../src/tokenizer.ts'
import { actual } from '../../src/budget.ts'
import { schedule, score, settings, type Run } from './score.ts'

const card = selectModel()
await withModel(card, async readyMs => {
  const {window,template} = await properties()
  const templateHash = createHash('sha256').update(template).digest('hex')
  const record:Run = {settings,card,build,window,templateHash,readyMs,results:[]}
  for (const job of schedule()) {
    const start = performance.now()
    const {content,usage,finish} = await complete(job.messages,
      {maxTokens:settings.maxTokens,schema:settings.responseSchema})
    const ms = Math.round(performance.now() - start)
    record.results.push({...job,mode:'cpu',raw:content,ms,finish,...actual(usage,finish)})
    writeFileSync('.local/eval.json',JSON.stringify(record,null,2))
    console.log(job.id,job.version,job.repeat,ms,content)
  }
  const report = score(record)
  writeFileSync('.local/eval-score.json',JSON.stringify(report,null,2))
  console.table(report.summary)
})
