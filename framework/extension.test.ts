import './offline.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { tool } from 'langchain'
import { z } from 'zod'
import { blockedIds } from '../lessons/025/blocked.ts'
import { demoSession, localReader, type ReadTool } from '../src/tools.ts'

test('025 局部增加只读查询，框架包装器沿用宿主授权',async () => {
  let reads = 0
  const source = localReader()
  const read:ReadTool = async a => {reads++; return source(a)}
  const manual = (project:string) => blockedIds(demoSession,project,read)
  const wrapped = tool(async ({project}) => JSON.stringify(await manual(project)),{
    name:'blockedIds',description:'列出本周阻塞编号',schema:z.strictObject({project:z.string()})
  })
  assert.deepEqual(await manual('PAY'),['PAY-103'])
  assert.equal(await wrapped.invoke({project:'PAY'}),'["PAY-103"]')
  await assert.rejects(manual('OPS'),/denied/)
  await assert.rejects(wrapped.invoke({project:'OPS'}),/denied/)
  assert.equal(reads,2)
})
