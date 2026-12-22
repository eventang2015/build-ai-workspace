import './offline.ts'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { selectModel, build } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { readTickets } from '../src/report.ts'
import { ticketStore } from '../src/tools.ts'
import { serveTickets } from '../src/business.ts'
import { connectTickets } from '../src/mcp.ts'
import { assist } from '../src/skills.ts'
import { frameworkWeekly } from './agent.ts'
import { schedule, summarize, type Row } from '../lessons/025/score.ts'

function fixed(clear:boolean) {
  const replies = [
    {name:'listTickets',args:{project:'PAY'}},
    ...clear ? [] : [{name:'getTicket',args:{project:'PAY',id:'PAY-103'}}],
    {name:'finish',args:{}},
    {done:2,blocked:clear ? [] : ['PAY-103']}
  ]
  return async () => {
    const next = replies.shift()
    if (!next) throw Error('固定序列耗尽')
    return JSON.stringify(next)
  }
}

const card = selectModel()
const rows:Row[] = []
await withModel(card, async readyMs => {
  for (const pair of schedule()) {
    const clear = pair.id === 'clear'
    const store = ticketStore(readTickets(clear ? 'lessons/020/clear.json' : 'lessons/000/pay.json'))
    const api = await serveTickets(store)
    try {
      const client = await connectTickets(api.port)
      try {
        const names = client.functions.map(t => t.function.name)
        for (const mode of pair.order) {
          const ask = pair.source === 'injected' ? fixed(clear) : undefined
          const before = api.paths.length
          const start = performance.now()
          const run = mode === 'manual' ? await assist('周报',client.read,names,{ask})
            : await frameworkWeekly(client.read,names,{ask})
          const elapsed = performance.now()-start
          const calls = run.modelCalls ?? []
          const raw = calls.map(c => (c as {raw:string}).raw)
          const messagesHash = createHash('sha256').update(JSON.stringify(
            calls.map(c => (c as {sent:object}).sent))).digest('hex')
          const row = {...pair,mode,raw,messagesHash,ms:Number(elapsed.toFixed(3)),paths:api.paths.slice(before),
            stop:run.stop,markdown:run.markdown,skill:run.skill?.hash}
          rows.push(row)
          console.log(pair.source,pair.id,pair.trial,mode,row.stop,row.ms)
        }
      } finally { await client.close() }
    } finally { await api.close() }
  }
  const lock = createHash('sha256').update(readFileSync('framework/package-lock.json')).digest('hex')
  writeFileSync('.local/bench.json',JSON.stringify({card,build,readyMs,lock,temperature:0,maxTokens:128,rows},null,2))
  console.table(summarize(rows))
})
