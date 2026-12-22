import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { endpoint } from '../src/model.ts'
import { doctor, extract, launch, portAvailable, selectModel } from './local.ts'

const base = new URL(endpoint).origin
const ms = (start: number) => Math.round(performance.now() - start)

export async function withModel<T>(card: ReturnType<typeof selectModel>,
  run: (readyMs: number, pid: number) => Promise<T>) {
  if (!await doctor(card)) throw Error('请先准备文件并确认端口空闲')
  const { exe } = extract()
  const start = performance.now()
  const server = launch(exe, card)
  const exited = once(server, 'exit')
  const stop = () => server.kill()
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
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
    return await run(readyMs, server.pid!)
  } finally {
    stop()
    await exited
    process.off('SIGINT', stop)
    process.off('SIGTERM', stop)
    assert.ok(await portAvailable(), '端口没有释放')
  }
}
