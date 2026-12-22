import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, statfsSync, statSync } from 'node:fs'
import { createServer } from 'node:net'
import { availableParallelism, cpus, freemem, totalmem } from 'node:os'
import { join, resolve } from 'node:path'
import cards from '../lessons/005/models.json' with { type: 'json' }

export const build = 'b13569'
export const cache = resolve(process.env.PAY_RESOURCES || '.local/resources')
export const runner = process.platform === 'win32'
  ? { file: 'llama-b13569-bin-win-cpu-x64.zip', bytes: 27740731,
      sha256: '778bfaefae5324ce9f5d1e188a5ed58890de06c9bc136510b7829e8318aceccc' }
  : { file: 'llama-b13569-bin-ubuntu-x64.tar.gz', bytes: 24812678,
      sha256: '0cd4c60cfb28431e971131d3521c37031da56eb31afad4df4576e9fe4537f263' }
export function selectModel(role = 'default') {
  const card = cards.find(c => c.role === role)
  if (!card) throw Error('型号只支持 default 或 optional，不自动切换')
  return card
}
type Resource = { file: string, bytes: number, sha256: string }

export async function check(path: string, spec: Resource) {
  if (!existsSync(path)) return '缺失'
  if (statSync(path).size !== spec.bytes) return '大小错误'
  const digest = createHash('sha256')
  for await (const chunk of createReadStream(path, { highWaterMark: 4 * 1024 * 1024 })) digest.update(chunk)
  return digest.digest('hex') === spec.sha256 ? '通过' : '摘要错误'
}

async function prepare(spec: Resource, url: string) {
  const path = join(cache, spec.file)
  const state = await check(path, spec)
  if (state === '通过') return
  if (state !== '缺失') throw Error(spec.file + ' ' + state + '，请先隔离损坏的文件')
  const partial = path + '.part'
  const result = spawnSync('curl', ['--fail', '--location', '--proto', '=https', '--retry', '2',
    '--continue-at', '-', '--output', partial, url], { stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) throw Error('下载失败，可重试或离线导入 ' + spec.file)
  const verify = await check(partial, spec)
  if (verify !== '通过') throw Error(spec.file + ' ' + verify + '，请检查 .part 文件')
  renameSync(partial, path)
}

export async function portAvailable() {
  return new Promise<boolean>((resolve, reject) => {
    const server = createServer()
    server.once('error', (e: NodeJS.ErrnoException) =>
      e.code === 'EADDRINUSE' ? resolve(false) : reject(e))
    server.listen(18081, '127.0.0.1', () => server.close(() => resolve(true)))
  })
}

export async function doctor(card: Resource) {
  const disk = statfsSync(cache)
  const mib = (bytes: number) => Math.floor(bytes / 1024 ** 2)
  console.log(process.platform, process.arch, process.version, cpus()[0]?.model,
    '逻辑处理器', availableParallelism(), '内存 MiB 可用/总量', mib(freemem()), '/', mib(totalmem()),
    '磁盘可用 MiB', mib(disk.bavail * disk.bsize))
  const free = await portAvailable()
  console.log('127.0.0.1:18081', free ? '空闲' : '占用，不会停止已有服务')
  let ok = free
  for (const spec of [runner, card]) {
    const state = await check(join(cache, spec.file), spec)
    console.log(spec.file, spec.bytes, spec.sha256, state)
    if (state !== '通过') ok = false
  }
  return ok
}

export function extract() {
  // 每次从刚通过摘要校验的发行包解到新目录，避免沿用陈旧的可执行文件。
  mkdirSync('.local', { recursive: true })
  const dir = mkdtempSync(resolve('.local/runner-'))
  const unpack = spawnSync('tar', ['-xf', join(cache, runner.file), '-C', dir], { stdio: 'inherit' })
  if (unpack.error) throw unpack.error
  if (unpack.status !== 0) throw Error('解包失败，请检查 tar 和磁盘')
  const name = process.platform === 'win32' ? 'llama-server.exe' : 'llama-server'
  const entry = readdirSync(dir, { recursive: true, withFileTypes: true }).find(f => f.name === name)
  if (!entry) throw Error('未找到 ' + name)
  return { dir, exe: join(entry.parentPath, entry.name) }
}

export function launch(exe: string, card: Resource) {
  const args = ['-m', join(cache, card.file), '--alias', 'qwen-local', '--offline',
    '--host', '127.0.0.1', '--port', '18081', '--cors-origins', 'localhost',
    '--device', 'none', '-ngl', '0', '-c', '2048', '-np', '1',
    '-t', '4', '-b', '128', '-ub', '128']
  console.log('llama-server', args.slice(2).join(' '))
  return spawn(exe, args, { stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true })
}

async function main() {
  const [action, role, source] = process.argv.slice(2)
  if (!['win32', 'linux'].includes(process.platform) || process.arch !== 'x64') {
    throw Error('本课自动准备仅提供 Windows 和 Ubuntu 的 x64 版本')
  }
  const card = selectModel(role)
  mkdirSync('.local', { recursive: true })
  mkdirSync(cache, { recursive: true })
  if (action === 'prepare') {
    const uri = source === 'modelscope'
      ? `https://modelscope.cn/models/${card.repo}/resolve/master/${card.file}`
      : `https://huggingface.co/${card.repo}/resolve/${card.revision}/${card.file}`
    await prepare(card, uri)
    await prepare(runner, `https://github.com/ggml-org/llama.cpp/releases/download/${build}/${runner.file}`)
  }
  if (!await doctor(card)) throw Error('环境未就绪，先检查上面的文件与端口')
  if (action === 'start') {
    const { exe } = extract()
    const child = launch(exe, card)
    child.on('error', e => { console.error(e.message); process.exitCode = 1 })
    child.on('exit', code => { process.exitCode = code ?? 1 })
    process.once('SIGINT', () => child.kill())
    process.once('SIGTERM', () => child.kill())
  }
}

if (import.meta.main) main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
