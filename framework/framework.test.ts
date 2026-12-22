import './offline.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { frameworkWeekly } from './agent.ts'
import { assist } from '../src/skills.ts'
import { localReader, toolNames, type ReadTool } from '../src/tools.ts'

const list = '{"name":"listTickets","args":{"project":"PAY"}}'
const get = '{"name":"getTicket","args":{"project":"PAY","id":"PAY-103"}}'
const finish = '{"name":"finish","args":{}}'
const valid = '{"done":2,"blocked":["PAY-103"]}'

for (const [name,script,expected,count] of [
  ['正常',[list,get,finish,valid],'完成',2],
  ['越权',[list.replace('PAY','OPS')],'denied',0],
  ['重复',Array(5).fill(list),'五轮上限',5],
  ['错误统计',[list,get,finish,valid.replace('2','3')],'周报事实错误',2],
  ['提前结束',[finish],'证据不足',0]
] as const) {
  test('024 同一检查表 '+name,async () => {
    const drafts = []
    for (const implementation of ['manual','framework']) {
      const inputs = [...script]
      const ask = async () => {
        const raw = inputs.shift()
        assert.ok(raw,'意外的模型请求')
        return raw
      }
      const store = localReader()
      let reads = 0
      const read:ReadTool = async a => {reads++; return store(a)}
      const result = implementation === 'manual' ? await assist('周报',read,[...toolNames],{ask})
        : await frameworkWeekly(read,[...toolNames],{ask})
      assert.equal(result.stop,expected)
      assert.equal(reads,count)
      assert.equal(inputs.length,0)
      assert.equal(Boolean(result.markdown),expected === '完成')
      drafts.push(result.markdown)
    }
    assert.equal(drafts[0],drafts[1])
  })
}

test('024 读取故障不再生成，禁用全部工具时零次模型请求',async () => {
  let calls = 0
  const ask = async () => { calls++; return list }
  const failed = await frameworkWeekly(async () => { throw Error('读取故障') },[...toolNames],{ask})
  assert.equal(failed.stop,'fault')
  assert.equal(calls,1)
  const denied = await frameworkWeekly(localReader(),[],{ask})
  assert.equal(denied.stop,'未获准读取列表')
  assert.equal(calls,1)
})
