import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

// 仅在对照实验的子进程中停用可选路线，保留默认服务的正常入口。
const disabled=['../lessons/063/roles.ts','../lessons/064/compare.ts','../src/fixed-route.ts']
const paths=disabled.map(path=>new URL(path,import.meta.url).pathname)
registerHooks({
  resolve(specifier,context,next) {
    const result=next(specifier,context)
    if(result.url.startsWith('file:')&&paths.includes(new URL(result.url).pathname))
      throw Error('本次已关闭可选路线')
    return result
  }
})
for(const path of disabled) await assert.rejects(import(path),/本次已关闭可选路线/)
await import('./instance.mjs')
