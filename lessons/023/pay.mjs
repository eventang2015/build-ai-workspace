import { selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { assist } from '../../src/skills.ts'
import { serveTickets } from '../../src/business.ts'
import { connectTickets } from '../../src/mcp.ts'

const api = await serveTickets()
try {
  const client = await connectTickets(api.port)
  try {
    const names = client.functions.map(f => f.function.name)
    console.log('发现', names.join(', '))
    await withModel(selectModel(), async () => {
      for (const input of ['本周周报', '查 PAY-103 风险', '看一下项目']) {
        const before = api.paths.length
        const report = await assist(input, client.read, names)
        console.log(input, report.skill?.file ?? '未选', '读取', api.paths.length - before)
        console.log(report.markdown ?? report.stop)
      }
    })
  } finally { await client.close() }
} finally { await api.close() }
