import { writeFileSync } from 'node:fs'
import { selectModel, build } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { localReader, ticketStore } from '../../src/tools.ts'
import { readTickets } from '../../src/report.ts'
import { weekly } from '../../src/loop.ts'

const card = selectModel()
await withModel(card, async readyMs => {
  const results = []
  for (const file of ['lessons/000/pay.json','lessons/020/clear.json']) {
    const read = localReader(ticketStore(readTickets(file)))
    for (const mode of ['fixed','agent'] as const) {
      const start = performance.now()
      const result = await weekly(mode,read)
      results.push({file,...result,ms:Math.round(performance.now() - start)})
      console.log(file,mode,result.stop,result.calls,result.markdown)
    }
  }
  writeFileSync('.local/loop.json',JSON.stringify({card,build,readyMs,
    temperature:0,maxTokens:128,results},null,2))
})
