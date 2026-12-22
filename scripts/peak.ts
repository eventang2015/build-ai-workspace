import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

export function peakBytes(pid: number) {
  if (process.platform === 'win32') {
    const output = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      `(Get-Process -Id ${pid}).PeakWorkingSet64`], { windowsHide: true, encoding: 'utf8' })
    return Number(output.trim())
  }
  const match = /VmHWM:\s+(\d+) kB/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))
  if (!match) throw Error('无法读取进程峰值')
  return Number(match[1]) * 1024
}
