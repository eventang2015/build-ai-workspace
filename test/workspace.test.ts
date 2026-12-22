import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseTask, runTask } from '../src/workspace.ts'
import { serveDesk } from '../src/web.ts'

test('026 页面和命令行共用查询、草稿、断连处理，拒绝跨来源请求',async () => {
  const ask = async () => '{"done":2,"blocked":["PAY-103"]}'
  let calls = 0
  const site = await serveDesk(async task => { calls++; return runTask(task,ask) })
  const post = (body:object,origin = site.origin) => fetch(site.origin+'/api/pay',{
    method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)
  })
  try {
    const good = {kind:'draft',sample:'pay'}
    assert.equal((await post(good,'http://example.invalid')).status,403)
    assert.equal((await post({...good,user:'reader'})).status,400)
    assert.equal((await post({kind:'detail',sample:'pay',id:'OPS-1'})).status,400)
    assert.equal((await post({...good,sample:'unknown'})).status,400)
    assert.equal(calls,0)
    assert.equal((await fetch(site.origin+'/src/model.ts')).status,404)
    const result = await post(good)
    assert.deepEqual(await result.json(),await runTask(parseTask(good),ask))
    const detail = await post({kind:'detail',sample:'pay',id:'PAY-103'})
    assert.equal((await detail.json()).data.source,'D')
    const down = await post({...good,disconnect:true})
    assert.equal(down.status,503)
    const body = await down.json()
    assert.match(body.error,/MCP/)
    assert.ok(!('markdown' in body))
    await assert.rejects(runTask(parseTask({...good,disconnect:true}),ask),/MCP/)
  } finally { await site.close() }
})
test('026 只发静态页面，错误不泄漏服务配置',async () => {
  const site = await serveDesk(async () => {throw Error('diagnostic-only')})
  try {
    const page = await fetch(site.origin)
    assert.match(page.headers.get('Content-Security-Policy')!,/default-src 'self'/)
    const assets = await page.text() + readFileSync('web/app.js','utf8')
    assert.doesNotMatch(assets,/18081|Authorization|process\.env|innerHTML|Bearer /)
    const reply = await fetch(site.origin+'/api/pay',{method:'POST',
      headers:{'Content-Type':'application/json',Origin:site.origin},
      body:JSON.stringify({kind:'list',sample:'pay'})})
    assert.equal(reply.status,503)
    assert.doesNotMatch(await reply.text(),/diagnostic-only/)
  } finally { await site.close() }
})
