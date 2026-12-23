import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { count, readTickets, review } from '../../src/report.ts'

const mode = process.argv[2]
if (mode !== '--mine' && mode !== '--reference') {
  throw Error('请选择 --mine 或 --reference')
}
const { qwen } = mode === '--mine'
  ? await import(pathToFileURL('.local/request.mjs').href)
  : await import('../../src/model.ts')
const envelope = (content: unknown) => ({ choices: [{ message: { content } }] })

async function probe(input: string, data: unknown, status = 200) {
  const calls: { url: unknown, init?: RequestInit }[] = []
  const send = async (url: unknown, init?: RequestInit) => {
    calls.push({ url, init })
    return Response.json(data, { status })
  }
  try {
    return await qwen(input, 1000, send)
  } finally {
    assert.equal(calls.length, 1, '每道题只用传入的 send 一次')
    const [{ url, init }] = calls
    assert.equal(url, 'http://127.0.0.1:18081/v1/chat/completions')
    assert.equal(init?.method, 'POST')
    assert.equal(init.redirect, 'error')
    assert.equal(new Headers(init.headers).get('content-type'), 'application/json')
    assert.ok(init.signal instanceof AbortSignal)
    assert.equal(typeof init.body, 'string')
    assert.deepEqual(JSON.parse(String(init.body)), {
      model: 'qwen-local', temperature: 0, max_tokens: 128,
      messages: [{ role: 'user', content: input }]
    })
  }
}

assert.equal(await probe('请查 "甲"\n第二行', envelope('第一条')), '第一条')
assert.equal(await probe('换一份输入', envelope('乙')), '乙')
for (const bad of [{}, { choices: [] }, { choices: [{ message: {} }, { message: { content: '乙' } }] },
  envelope('  '), envelope(3)]) {
  await assert.rejects(probe('取正文', bad), /缺少正文/)
}
await assert.rejects(probe('临时故障', envelope('仍有内容'), 503), /HTTP 503/)
const facts = count(readTickets('lessons/000/pay.json'))
const wrong = '完成数：3\n阻塞编号：PAY-103\n说明：待核。'
const raw = await probe('写周报', envelope(wrong))
assert.equal(raw, wrong)
assert.equal(review(facts, raw).error, '完成数不符')
console.log('REQUEST PASS 2 6 1', mode, '注入响应')
