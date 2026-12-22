// 独立验收入口。仅启动并关闭本次创建的子进程。
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { setTimeout as sleep } from 'node:timers/promises'
import { endpoint } from '../src/model.ts'
import { prompt, readTickets } from '../src/report.ts'
import { build, doctor, extract, launch, portAvailable, selectModel } from './local.ts'

const base = new URL(endpoint).origin
const card = selectModel(process.argv[2])
const ms = (start: number) => Math.round(performance.now() - start)

async function runNode(args: string[]) {
  const child = spawn(process.execPath, ['--use-env-proxy', ...args], { windowsHide: true })
  let out = ''
  let err = ''
  child.stdout.setEncoding('utf8').on('data', data => out += data)
  child.stderr.setEncoding('utf8').on('data', data => err += data)
  const [code] = await once(child, 'close')
  return { code, out, err }
}

async function runCli(...args: string[]) {
  const npm = process.env.npm_execpath
  const result = await runNode(npm ? [npm, '--offline', 'start', '--', ...args] : ['src/cli.ts', ...args])
  console.log(result.out, result.err)
  assert.match(result.out, /模式 qwen/)
  assert.match(result.out, /本机请求次数 1/)
  return result
}

async function report(file: string, ...args: string[]) {
  const result = await runCli('--file', file, ...args)
  assert.ok(result.code === 0 || result.code === 2, '没有获得模型回答')
  assert.match(result.out, /原答（说明待核）/)
  if (result.code === 2) {
    assert.match(result.err, /复核拒绝/)
    assert.doesNotMatch(result.out, /程序交付/)
  } else {
    assert.match(result.out, file.endsWith('switch.json') ? /完成 1 项，阻塞编号为PAY-201、PAY-203/ : /完成 2 项，阻塞编号为PAY-103/)
  }
  return result
}

// 另发一次流式请求，记录收到首个非空文本片段的时间。
async function firstText() {
  const input = prompt(readTickets('lessons/000/pay.json'))
  const start = performance.now()
  const response = await fetch(endpoint, {
    method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'qwen-local', messages: [{ role: 'user', content: input }],
      temperature: 0, max_tokens: 128, stream: true }), signal: AbortSignal.timeout(60000)
  })
  if (!response.ok || !response.body) throw Error('流式请求失败 ' + response.status)
  let pending = ''
  let text = ''
  let first: number | undefined
  let done = false
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    const lines = (pending + chunk).split('\n')
    pending = lines.pop()!
    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      const value = line.slice(5).trim()
      if (value === '[DONE]') { done = true; continue }
      const part = JSON.parse(value).choices?.[0]?.delta?.content
      if (part) { first ??= ms(start); text += part }
    }
  }
  assert.ok(done && first !== undefined, '没有收到完整文本流')
  return { first, total: ms(start), text }
}

function peakBytes(pid: number) {
  if (process.platform === 'win32') {
    const output = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      `(Get-Process -Id ${pid}).PeakWorkingSet64`], { windowsHide: true, encoding: 'utf8' })
    return Number(output.trim())
  }
  const match = /VmHWM:\s+(\d+) kB/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))
  if (!match) throw Error('无法读取进程峰值')
  return Number(match[1]) * 1024
}

async function verify() {
  if (!await doctor(card)) throw Error('请先准备文件并确认端口空闲')
  const { exe } = extract()
  const start = performance.now()
  const server = launch(exe, card)
  const exited = once(server, 'exit')
  const stop = () => server.kill()
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  let results
  try {
    for (;;) {
      if (server.exitCode !== null || server.signalCode) throw Error('服务提前退出')
      if (ms(start) > 180000) throw Error('服务启动超时')
      try {
        const res = await fetch(base + '/health', { redirect: 'error', signal: AbortSignal.timeout(1500) })
        await res.text()
        if (res.ok) break
      } catch (e) {
        if (!(e instanceof TypeError && e.message === 'fetch failed')) throw e
      }
      await sleep(200)
    }
    const readyMs = ms(start)
    const original = await report('lessons/000/pay.json')
    const repeat = await report('lessons/000/pay.json')
    const changed = await report('lessons/006/switch.json')
    const stream = await firstText()
    const assisted = await report('lessons/000/pay.json', '--facts-first')
    const assistedChanged = await report('lessons/006/switch.json', '--facts-first')
    const timeout = await runCli('--timeout-ms', '1')
    assert.equal(timeout.code, 1)
    assert.match(timeout.err, /请求超时 1 ms/)
    const peak = peakBytes(server.pid!)
    assert.ok(peak > 0)
    results = { build, card, readyMs, original, repeat, changed, stream, assisted, assistedChanged, timeout, peak }
  } finally {
    stop()
    await exited
    process.off('SIGINT', stop)
    process.off('SIGTERM', stop)
  }
  assert.ok(await portAvailable(), '端口没有释放')
  const stopped = await runCli()
  assert.equal(stopped.code, 1)
  assert.match(stopped.err, /本机 Qwen 请求失败.*未交付/)
  assert.doesNotMatch(stopped.out, /原答|程序交付/)
  return { ...results, stopped }
}

// 仅影响这棵进程树的 HTTP 代理。只放行本机回环，禁止代理转发。
let denied = 0
const deny = createServer((_request, response) => {
  denied++
  response.writeHead(403)
  response.end()
})
deny.on('connect', (_request, socket) => {
  denied++
  socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
})
deny.listen(0, '127.0.0.1')
await once(deny, 'listening')
try {
  const address = deny.address()
  assert.ok(address && typeof address !== 'string')
  for (const key of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'NO_PROXY']) {
    const value = key === 'NO_PROXY' ? '127.0.0.1,localhost' : 'http://127.0.0.1:' + address.port
    process.env[key] = process.env[key.toLowerCase()] = value
  }
  process.env.NODE_USE_ENV_PROXY = '1'
  const control = await runNode(['-e', "fetch('https://offline.invalid').then(()=>process.exit(1),()=>process.exit(0))"])
  assert.equal(control.code, 0)
  assert.ok(denied > 0, '外连探针未经过拒绝代理')
  const before = denied
  const evidence = await verify()
  assert.equal(denied, before, '模型实验期间出现额外外连')
  const path = `.local/verify-${card.role}.json`
  writeFileSync(path, JSON.stringify({ controlDenied: before, ...evidence }, null, 2))
  console.log('实测记录', path, '就绪 ms', evidence.readyMs, '首段 ms', evidence.stream.first,
    '推理进程峰值字节', evidence.peak)
} finally {
  deny.close()
}
