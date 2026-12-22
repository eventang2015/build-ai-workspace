import { writeFileSync } from 'node:fs'
import { build, selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { connectTickets } from '../../src/mcp.ts'
import { serveTickets } from '../../src/business.ts'
import { assist } from '../../src/skills.ts'

const api = await serveTickets()
try {
  const client = await connectTickets(api.port)
  try {
    const names = client.functions.map(t => t.function.name)
    const card = selectModel()
    await withModel(card,async readyMs => {
      const results = []
      for (const [input,version] of [['本周周报',2],['查 PAY-103 风险',1],['看一下项目',undefined],['本周周报',1]] as const) {
        const start = performance.now()
        const before = api.paths.length
        const result = await assist(input,client.read,names,{version})
        const reads = api.paths.length - before
        results.push({input,...result,reads,ms:Math.round(performance.now()-start)})
        console.log(input,result.skill?.file,result.skill?.allowed,reads,result.stop,result.markdown)
      }
      writeFileSync('.local/skills.json',JSON.stringify({card,build,readyMs,
        temperature:0,maxTokens:128,names,results},null,2))
    })
  } finally { await client.close() }
} finally { await api.close() }
