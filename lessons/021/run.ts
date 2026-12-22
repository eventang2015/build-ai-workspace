import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { build, selectModel } from '../../scripts/local.ts'
import { withModel } from '../../scripts/session.ts'
import { weekly, generate } from '../../src/loop.ts'
import { localReader } from '../../src/tools.ts'
import { faults } from './faults.ts'

const card = selectModel()
const read = localReader()
await withModel(card,async readyMs => {
  const controller = new AbortController()
  const begin = performance.now()
  let tools = 0
  let first
  const cancelled = await weekly('agent',async action => {
    tools++
    return read(action)
  },async (messages,schema,signal) => {
    const raw = await generate(messages,schema,signal)
    first = {messages,raw,ms:Math.round(performance.now()-begin)}
    controller.abort()
    return raw
  },{signal:controller.signal})
  assert.ok(first)
  assert.equal(cancelled.stop,'已取消')
  assert.equal(tools,0)
  console.log('真实首轮返回后取消',cancelled.stop,'工具读取',tools)

  const start = performance.now()
  const normal = await weekly('agent',read)
  const ms = Math.round(performance.now()-start)
  writeFileSync('.local/harness.json',JSON.stringify({card,build,readyMs,
    temperature:0,maxTokens:128,first,cancelled,tools,normal,ms},null,2))
  console.log('独立正常请求',normal.stop,normal.events)
})
const injected = await faults()
writeFileSync('.local/injected.json',JSON.stringify(injected,null,2))
console.table(injected.map(({id,stop,reads}) => ({id,stop,reads})))
