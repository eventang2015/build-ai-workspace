import { readFileSync } from 'node:fs'
import { checkDraft } from '../../src/draft.ts'
import { readTickets } from '../../src/report.ts'

const raw = readFileSync(process.argv[2] ?? 'lessons/016/valid.json','utf8')
const result = checkDraft(readTickets('lessons/000/pay.json'), raw)
if ('error' in result) {
  console.error(result.error)
  process.exitCode = 1
} else console.log(result.markdown)
