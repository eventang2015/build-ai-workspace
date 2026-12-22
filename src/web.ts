import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { parseTask, runTask } from './workspace.ts'

const assets = new Map([
  ['/',['index.html','text/html']],
  ['/app.js',['app.js','text/javascript']],
  ['/style.css',['style.css','text/css']]
])

export async function serveDesk(run = runTask) {
  let busy = false
  let origin = ''
  const server = createServer(async (req,res) => {
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
    function json(code:number,body:object) {
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'})
      res.end(JSON.stringify(body))
    }
    if ('http://' + req.headers.host !== origin) return json(403,{error:'请使用本机地址'})
    const asset = assets.get(req.url ?? '')
    if (req.method === 'GET' && asset) {
      const [file,mime] = asset
      const bytes = readFileSync(new URL('../web/' + file,import.meta.url))
      res.writeHead(200,{'Content-Type':mime+'; charset=utf-8'})
      res.end(bytes)
      return
    }
    if (req.url !== '/api/pay' || req.method !== 'POST') return json(404,{error:'未知入口'})
    if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') {
      return json(403,{error:'请从当前页面操作'})
    }
    let task
    try {
      let body = ''
      for await (const chunk of req.setEncoding('utf8')) {
        body += chunk
        if (body.length > 1024) return json(413,{error:'请求过长'})
      }
      task = parseTask(JSON.parse(body))
    } catch { return json(400,{error:'请检查操作、样本与 PAY 编号'}) }
    if (busy) return json(409,{error:'上一项任务仍在运行，请稍后重试'})
    busy = true
    try {
      json(200,await run(task))
    } catch (error) {
      const text = error instanceof Error ? error.message : ''
      const userMessage = /^(MCP 工单读取失败|未生成私稿|本批次没有|拒绝查询)/.test(text) ?
        text : '本机服务未能完成请求，请查看终端'
      console.error('PAY 请求失败',text)
      json(503,{error:userMessage})
    } finally { busy = false }
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('页面未启动')
  origin = 'http://127.0.0.1:' + address.port
  return {origin,close:async () => {
    const closed = once(server,'close')
    server.close()
    await closed
  }}
}
