import './offline.ts'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { build, selectModel } from '../scripts/local.ts'
import { withModel } from '../scripts/session.ts'
import { connectTickets } from '../src/mcp.ts'
import { serveTickets } from '../src/business.ts'
import { assist } from '../src/skills.ts'
import { frameworkWeekly } from './agent.ts'

const api = await serveTickets()
try {
  const client = await connectTickets(api.port)
  try {
    const names = client.functions.map(t => t.function.name)
    const card = selectModel()
    await withModel(card,async readyMs => {
      const results = []
      for (const mode of ['manual','framework']) {
        const start = performance.now()
        const before = api.paths.length
        const result = mode === 'manual' ? await assist('本周周报',client.read,names)
          : await frameworkWeekly(client.read,names)
        const paths = api.paths.slice(before)
        const row = {implementation:mode,...result,paths,ms:Math.round(performance.now()-start)}
        results.push(row)
        console.log(mode,result.stop,row.ms,paths,result.markdown)
      }
      const lock = createHash('sha256').update(readFileSync(new URL('package-lock.json',import.meta.url))).digest('hex')
      writeFileSync('.local/framework.json',JSON.stringify({card,build,readyMs,lock,
        temperature:0,maxTokens:128,names,results},null,2))
      assert.equal(results[0].stop,'完成')
      assert.equal(results[1].stop,'完成')
      assert.deepEqual(results[0].paths,results[1].paths)
      assert.equal(results[0].markdown,results[1].markdown)
    })
  } finally { await client.close() }
} finally { await api.close() }
