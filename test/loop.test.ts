import { check } from '../lessons/020/check.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { weekly, type Generate } from '../src/loop.ts'
import { localReader, ticketStore } from '../src/tools.ts'
import { readTickets } from '../src/report.ts'

const list = '{"name":"listTickets","args":{"project":"PAY"}}'
const detail = '{"name":"getTicket","args":{"project":"PAY","id":"PAY-103"}}'
const finish = '{"name":"finish","args":{}}'
const valid = '{"done":2,"blocked":["PAY-103"]}'
function script(...items:string[]):Generate {
  return async () => {
    const item = items.shift()
    assert.ok(item,'发生意外请求')
    return item
  }
}
test('020 相同事实门槛，少一次详情或篡改合计都不交付', async () => {
  const read = localReader()
  const a = await weekly('agent',read,script(list,detail,finish,valid))
  const b = await weekly('fixed',read,script(valid))
  assert.ok(a.markdown?.includes('[D v1]'))
  assert.equal(a.markdown,b.markdown)
  assert.equal((await weekly('agent',read,script(list,finish))).stop,'证据不足')
  assert.equal((await weekly('fixed',read,script(valid.replace('2','3')))).stop,'周报事实错误')
})
test('020 重复五轮触顶，既不读取第六次也不生成周报', async () => {
  let tools = 0
  const read = localReader()
  const result = await weekly('agent',async a => { tools++; return read(a) },async () => list)
  assert.equal(result.stop,'五轮上限')
  assert.equal(tools,5)
  assert.equal(result.calls,5)
  assert.equal(result.markdown,undefined)
})
test('020 旧失败轨迹单独保存，重放时拦截多余查询与过早结束', async () => {
  for (const [file,reason] of [['early-stop','证据不足'],['unneeded','多余详情请求']]) {
    const run = JSON.parse(readFileSync('lessons/020/' + file + '.json','utf8')).results[3]
    const read = localReader(ticketStore(readTickets(run.file)))
    const result = await weekly('agent',async a => {
      assert.equal(a.name,'listTickets')
      return read(a)
    },script(...run.trace.map((step:{raw:string}) => step.raw)))
    assert.equal(result.stop,reason)
    assert.equal(result.markdown,undefined)
  }
})
test('020 非 JSON、未知工具、错误返回和传输故障不能伪造工单', async () => {
  const never = async () => assert.fail('不应查询')
  assert.equal((await weekly('agent',never,script('无'))).stop,'动作无法解析')
  assert.equal((await weekly('agent',never,script('{"name":"drop","args":{}}'))).stop,'denied')
  assert.equal((await weekly('agent',async () => {throw Error('故障')},script(list))).stop,'fault')
  assert.equal((await weekly('agent',async () => undefined,script(list))).stop,'empty')
  await assert.rejects(weekly('agent',never,async () => {throw Error('模型离线')}),/模型离线/)
})

test('020 对照实测的四条完整轨迹', () => check('lessons/020/observed.json'))
