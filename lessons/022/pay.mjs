import { selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { weekly } from '../../src/loop.ts'
import { serveTickets } from '../../src/business.ts'
import { connectTickets } from '../../src/mcp.ts'

const api = await serveTickets()
try {
  const client = await connectTickets(api.port)
  try {
    const names = client.functions.map(f => f.function.name)
    console.log('发现', names.join(', '))
    await withModel(selectModel(), async () => {
      const report = await weekly('agent', client.read)
      console.log('工单接口实收', api.paths)
      if (!report.markdown) throw Error(report.stop)
      console.log(report.markdown)
      if (api.paths.length !== 2) throw Error('读取次数有变')
      console.log('两次读取通过')
    })
  } finally { await client.close() }
} finally { await api.close() }
